import type { AwgModelSpec } from "./awgModels";
import { computeEqualCapexPvOnlyKwp, computeLcowBreakdown } from "./economics";
import { estimateHourlyAwgPerformance } from "./psychrometrics";
import type { RawForecastHour } from "./scheduler";
import type { AtlasSite } from "./types";

/**
 * Off-Grid Solar + Battery Sizer solving Al Dhafra's Solar-vs-Humidity Phase Mismatch:
 * Solar irradiance peaks midday (10:00–16:00) when desert RH is lowest (~25%),
 * whereas ambient humidity peaks overnight/pre-dawn (22:00–07:00, ~55–90% RH).
 *
 * Explicitly documented engineering constants:
 * - Desert PV Performance Ratio (dust/heat derating): PR = 0.78
 * - Battery Usable Depth-of-Discharge (LiFePO4): DoD = 0.85
 * - Battery Round-Trip Efficiency: RTE = 0.90
 */
export const DESERT_PV_PERFORMANCE_RATIO = 0.78;
export const BATTERY_USABLE_DOD = 0.85;
export const BATTERY_ROUND_TRIP_EFF = 0.9;

export interface SolarSizingResult {
  pvArrayKwp: number;
  batteryCapacityKwh: number;
  usableBatteryKwh: number;
  solarGenerated48hKwh: number;
  directMiddayLiters: number;
  directMiddayKwhUsed: number;
  directCurtailedKwh: number;
  // Equal-CAPEX Comparison (Strategy C: spending the battery AED budget on extra PV panels, 0 kWh battery)
  equalCapexPvOnlyKwp: number;
  equalCapexPvOnlyLiters: number;
  equalCapexPvOnlyKwhUsed: number;
  equalCapexPvOnlyCurtailedKwh: number;
  gainVsEqualCapexPvOnlyPct: number;
  totalCapexAed: number;
  lcowNightShiftAedPerL: number;
  lcowEqualCapexPvOnlyAedPerL: number;
  // Strategy B: NADA Solar + Battery Night-Shift
  nightShiftLiters: number;
  nightShiftKwhUsed: number;
  nightShiftDustLockedHours: number;
  extraLitersFromBattery: number;
  extraWaterPctFromBattery: number;
  recommendedMinBatteryKwh: number;
  hourlyBatterySocPct: number[];
}

export function simulateOffGridSolarVsNightShift(
  rawHours: RawForecastHour[],
  elevationM: number,
  model: AwgModelSpec,
  pvArrayKwp: number,
  batteryCapacityKwh: number,
  pm10LockoutThreshold: number,
  pvCostAedPerKwp?: number,
  batteryCostAedPerKwh?: number
): SolarSizingResult {
  const hours = rawHours.slice(0, 48);
  const usableBatteryKwh = Math.max(0, batteryCapacityKwh * BATTERY_USABLE_DOD);
  const safePvKwp = Math.max(0.1, pvArrayKwp);

  const hourlyPerf = hours.map((h) => ({
    raw: h,
    solarKwh: ((h.solarWm2 ?? 0) / 1000.0) * safePvKwp * DESERT_PV_PERFORMANCE_RATIO,
    perf: estimateHourlyAwgPerformance(h.tempC, h.rhPct, elevationM, model),
    dustLocked: h.pm10 >= pm10LockoutThreshold,
  }));

  const solarGenerated48hKwh = hourlyPerf.reduce((s, h) => s + h.solarKwh, 0);

  // Strategy A: Direct Midday Solar Only (same PV, 0 kWh battery)
  let directMiddayLiters = 0;
  let directMiddayKwhUsed = 0;
  let directCurtailedKwh = 0;

  for (const h of hourlyPerf) {
    if (h.solarKwh <= 0.01) continue;
    if (!h.perf.eligible || h.perf.kwhPerHour <= 0) {
      directCurtailedKwh += h.solarKwh;
      continue;
    }
    const used = Math.min(h.solarKwh, h.perf.kwhPerHour);
    const frac = used / h.perf.kwhPerHour;
    directMiddayLiters += h.perf.litersPerHour * frac;
    directMiddayKwhUsed += used;
    directCurtailedKwh += h.solarKwh - used;
  }

  // Strategy C: Equal-CAPEX Larger PV-Only (spend battery budget on more PV panels, 0 kWh battery)
  const costOverrides = {
    ...(pvCostAedPerKwp !== undefined ? { pvCostAedPerKwp } : {}),
    ...(batteryCostAedPerKwh !== undefined ? { batteryCostAedPerKwh } : {}),
  };
  const equalCapexPvOnlyKwp = computeEqualCapexPvOnlyKwp(
    safePvKwp,
    batteryCapacityKwh,
    costOverrides
  );
  let equalCapexPvOnlyLiters = 0;
  let equalCapexPvOnlyKwhUsed = 0;
  let equalCapexPvOnlyCurtailedKwh = 0;

  for (const h of hourlyPerf) {
    const bigSolarKwh =
      ((h.raw.solarWm2 ?? 0) / 1000.0) * equalCapexPvOnlyKwp * DESERT_PV_PERFORMANCE_RATIO;
    if (bigSolarKwh <= 0.01) continue;
    if (!h.perf.eligible || h.perf.kwhPerHour <= 0) {
      equalCapexPvOnlyCurtailedKwh += bigSolarKwh;
      continue;
    }
    const used = Math.min(bigSolarKwh, h.perf.kwhPerHour);
    const frac = used / h.perf.kwhPerHour;
    equalCapexPvOnlyLiters += h.perf.litersPerHour * frac;
    equalCapexPvOnlyKwhUsed += used;
    equalCapexPvOnlyCurtailedKwh += bigSolarKwh - used;
  }

  // Strategy B: NADA Solar + Battery Night-Shift
  // Charges LiFePO4 battery from daytime solar surplus and dispatches greedily into each 24h day's
  // highest-L/kWh dust-safe hours (predominantly overnight/pre-dawn).
  const initialSocKwh = usableBatteryKwh * 0.5;
  let socKwh = initialSocKwh;
  const hourlyBatterySocPct: number[] = new Array(hours.length).fill(0);

  // Plan target dispatch schedule per 24h day bounded by daily solar capture & battery capacity
  const dayPlannedKwh = new Array(hours.length).fill(0);
  for (const dayIdx of [0, 1]) {
    const start = dayIdx * 24;
    const end = Math.min(hours.length, start + 24);
    const daySolarTotal = hourlyPerf
      .slice(start, end)
      .reduce((s, h) => s + h.solarKwh, 0);

    // Effective dispatch budget accounts for battery RTE on stored fraction
    const dayBudget = daySolarTotal * 0.92;
    const candidates = hourlyPerf
      .slice(start, end)
      .map((item, offset) => ({ idx: start + offset, item }))
      .filter((x) => !x.item.dustLocked && x.item.perf.eligible && x.item.perf.kwhPerHour > 0)
      .sort((a, b) => b.item.perf.litersPerKwh - a.item.perf.litersPerKwh);

    let rem = dayBudget;
    for (const c of candidates) {
      if (rem <= 0.01) break;
      const take = Math.min(rem, c.item.perf.kwhPerHour);
      dayPlannedKwh[c.idx] = take;
      rem -= take;
    }
  }

  let nightShiftLiters = 0;
  let nightShiftKwhUsed = 0;

  for (let i = 0; i < hourlyPerf.length; i++) {
    const h = hourlyPerf[i];
    const desired = dayPlannedKwh[i];

    // Solar first feeds load directly; surplus charges battery at RTE, deficit draws from battery
    if (h.solarKwh >= desired) {
      const surplus = h.solarKwh - desired;
      socKwh = Math.min(usableBatteryKwh, socKwh + surplus * BATTERY_ROUND_TRIP_EFF);
      if (desired > 0 && h.perf.kwhPerHour > 0) {
        nightShiftKwhUsed += desired;
        nightShiftLiters += h.perf.litersPerHour * (desired / h.perf.kwhPerHour);
      }
    } else {
      const deficit = desired - h.solarKwh;
      const drawn = Math.min(socKwh, deficit);
      socKwh -= drawn;
      const actualLoad = h.solarKwh + drawn;
      if (actualLoad > 0 && !h.dustLocked && h.perf.eligible && h.perf.kwhPerHour > 0) {
        const capped = Math.min(actualLoad, h.perf.kwhPerHour);
        nightShiftKwhUsed += capped;
        nightShiftLiters += h.perf.litersPerHour * (capped / h.perf.kwhPerHour);
      }
    }

    hourlyBatterySocPct[i] =
      usableBatteryKwh > 0 ? Math.round((socKwh / usableBatteryKwh) * 100) : 0;
  }

  const nightShiftDustLockedHours = hourlyPerf.filter((h) => h.dustLocked).length;
  const extraLitersFromBattery = Math.max(0, nightShiftLiters - directMiddayLiters);
  const extraWaterPctFromBattery =
    directMiddayLiters > 0
      ? Math.round((extraLitersFromBattery / directMiddayLiters) * 1000) / 10
      : 0;

  // Honest signed delta vs Equal-CAPEX larger PV-Only
  const gainVsEqualCapexPvOnlyPct =
    equalCapexPvOnlyLiters > 0
      ? Math.round(((nightShiftLiters - equalCapexPvOnlyLiters) / equalCapexPvOnlyLiters) * 1000) /
        10
      : nightShiftLiters > 0
      ? 100
      : 0;

  // 48h-annualized indicative LCOW comparison (both use exact same CAPEX!)
  const annualScale = 365 / Math.max(1, hours.length / 24);
  const nightEcon = computeLcowBreakdown({
    awgUnits: 1,
    modelId: model.id,
    pvKwp: safePvKwp,
    batteryKwh: batteryCapacityKwh,
    annualLiters: nightShiftLiters * annualScale,
    annualKwh: nightShiftKwhUsed * annualScale,
    assumptions: costOverrides,
  });
  const pvOnlyEcon = computeLcowBreakdown({
    awgUnits: 1,
    modelId: model.id,
    pvKwp: equalCapexPvOnlyKwp,
    batteryKwh: 0,
    annualLiters: equalCapexPvOnlyLiters * annualScale,
    annualKwh: equalCapexPvOnlyKwhUsed * annualScale,
    assumptions: costOverrides,
  });

  // Recommended battery size to buffer 1 day's optimal night run
  const recommendedMinBatteryKwh = Math.round(
    (model.recommendedDailyEnergyKwh * 0.85) / (BATTERY_USABLE_DOD * BATTERY_ROUND_TRIP_EFF)
  );

  return {
    pvArrayKwp: safePvKwp,
    batteryCapacityKwh,
    usableBatteryKwh: Math.round(usableBatteryKwh * 10) / 10,
    solarGenerated48hKwh: Math.round(solarGenerated48hKwh * 10) / 10,
    directMiddayLiters: Math.round(directMiddayLiters * 10) / 10,
    directMiddayKwhUsed: Math.round(directMiddayKwhUsed * 10) / 10,
    directCurtailedKwh: Math.round(directCurtailedKwh * 10) / 10,
    equalCapexPvOnlyKwp,
    equalCapexPvOnlyLiters: Math.round(equalCapexPvOnlyLiters * 10) / 10,
    equalCapexPvOnlyKwhUsed: Math.round(equalCapexPvOnlyKwhUsed * 10) / 10,
    equalCapexPvOnlyCurtailedKwh: Math.round(equalCapexPvOnlyCurtailedKwh * 10) / 10,
    gainVsEqualCapexPvOnlyPct,
    totalCapexAed: nightEcon.totalCapexAed,
    lcowNightShiftAedPerL: nightEcon.offGridLcowAedPerL,
    lcowEqualCapexPvOnlyAedPerL: pvOnlyEcon.offGridLcowAedPerL,
    nightShiftLiters: Math.round(nightShiftLiters * 10) / 10,
    nightShiftKwhUsed: Math.round(nightShiftKwhUsed * 10) / 10,
    nightShiftDustLockedHours,
    extraLitersFromBattery: Math.round(extraLitersFromBattery * 10) / 10,
    extraWaterPctFromBattery,
    recommendedMinBatteryKwh,
    hourlyBatterySocPct,
  };
}

export interface FleetSizingRecommendation {
  unitsNeeded: number;
  expectedDailyLitersPerUnit: number;
  totalDailyKwhNeeded: number;
  recommendedPvKwp: number;
  recommendedBatteryKwh: number;
  nightShiftGainPct: number;
  estimatedCapexAed: number;
  estimatedOffGridLcowAedPerL: number;
  estimatedGridLcowAedPerL: number;
  bottledWaterPaybackYears: number | null;
}

/**
 * Recommends fleet count + solar PV + LiFePO4 battery sizing & indicative LCOW
 * for a target community/farm daily water demand at a specific Al Dhafra Atlas site.
 */
export function recommendOffGridSystem(
  targetLitersPerDay: number,
  site: AtlasSite,
  model: AwgModelSpec
): FleetSizingRecommendation {
  const scaleFactor = model.ratedLitersPerDay / 220.0; // Atlas reference is GEN-M1 (220 L/day)
  const expectedDailyLitersPerUnit = Math.max(
    1,
    Math.round(site.annualAvgDailyLiters * scaleFactor * 10) / 10
  );
  const unitsNeeded = Math.max(1, Math.ceil(targetLitersPerDay / expectedDailyLitersPerUnit));
  const eff = Math.max(1.5, site.annualAvgLitersPerKwh);
  const totalDailyKwhNeeded = Math.round((targetLitersPerDay / eff) * 10) / 10;

  const peakSun = Math.max(4.5, site.meanPeakSunHours || 5.8);
  const recommendedPvKwp =
    Math.round(
      (totalDailyKwhNeeded / (peakSun * DESERT_PV_PERFORMANCE_RATIO * BATTERY_ROUND_TRIP_EFF)) *
        10
    ) / 10;

  // Islands with steady high daytime RH (~67%) need less battery buffering than inland Liwa (~26% day vs 55% night)
  const rhRatio = site.nighttimeMeanRhPct / Math.max(15, site.daytimeMeanRhPct);
  const nightShare = rhRatio > 1.3 ? 0.85 : 0.45;
  const recommendedBatteryKwh = Math.ceil(
    (totalDailyKwhNeeded * nightShare) / (BATTERY_USABLE_DOD * BATTERY_ROUND_TRIP_EFF)
  );

  const econ = computeLcowBreakdown({
    awgUnits: unitsNeeded,
    modelId: model.id,
    pvKwp: recommendedPvKwp,
    batteryKwh: recommendedBatteryKwh,
    annualLiters: targetLitersPerDay * 365,
    annualKwh: totalDailyKwhNeeded * 365,
  });

  return {
    unitsNeeded,
    expectedDailyLitersPerUnit,
    totalDailyKwhNeeded,
    recommendedPvKwp,
    recommendedBatteryKwh,
    nightShiftGainPct: site.backtest?.gainVsNaiveEqualEnergyPct ?? 0,
    estimatedCapexAed: econ.totalCapexAed,
    estimatedOffGridLcowAedPerL: econ.offGridLcowAedPerL,
    estimatedGridLcowAedPerL: econ.gridLcowAedPerL,
    bottledWaterPaybackYears: econ.bottledWaterPaybackYears,
  };
}
