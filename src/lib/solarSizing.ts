import type { AwgModelSpec } from "./awgModels";
import { computeEqualCapexPvOnlyKwp, computeLcowBreakdown } from "./economics";
import { estimateHourlyAwgPerformance } from "./psychrometrics";
import type { RawForecastHour } from "./scheduler";
import type { AtlasSite } from "./types";

type HourlyAwgPerformance = ReturnType<typeof estimateHourlyAwgPerformance>;

/**
 * Off-Grid Solar + Battery Sizer solving Al Dhafra's Solar-vs-Humidity Phase Mismatch:
 * Solar irradiance peaks midday (10:00–16:00) when desert RH is lowest (~25%),
 * whereas ambient humidity peaks overnight/pre-dawn (22:00–07:00, ~55–90% RH).
 */
export const DESERT_PV_PERFORMANCE_RATIO = 0.78;
export const PV_AREA_M2_PER_KWP = 5.5;
export const BATTERY_USABLE_DOD = 0.85;
export const BATTERY_ROUND_TRIP_EFF = 0.9;

const FIXED_NIGHT_PRIORITY = [
  0, 1, 2, 3, 4, 5, 6, 23, 22, 7, 21, 20, 8, 19, 18, 9, 17, 16, 10, 15, 14, 11, 13, 12,
];
const FIXED_NIGHT_RANK = new Map(FIXED_NIGHT_PRIORITY.map((hr, rank) => [hr, rank]));

export interface SolarSizingResult {
  pvArrayKwp: number;
  batteryCapacityKwh: number;
  usableBatteryKwh: number;
  solarGenerated48hKwh: number;
  directMiddayLiters: number;
  directMiddayKwhUsed: number;
  directCurtailedKwh: number;
  // Equal-CAPEX 1-unit reference
  equalCapexPvOnlyKwp: number;
  equalCapexPvOnlyLiters: number;
  equalCapexPvOnlyKwhUsed: number;
  equalCapexPvOnlyCurtailedKwh: number;
  gainVsEqualCapexPvOnlyPct: number;
  totalCapexAed: number;
  lcowNightShiftAedPerL: number;
  lcowEqualCapexPvOnlyAedPerL: number;
  // Same PV + Battery dispatched by NADA Forecast vs. Dumb Fixed Night Timer (00:00–06:00)
  nightShiftLiters: number;
  nightShiftKwhUsed: number;
  batteryFixedTimerLiters: number;
  batteryFixedTimerKwhUsed: number;
  forecastVsTimerOnBatteryPct: number;
  nightShiftDustLockedHours: number;
  extraLitersFromBattery: number;
  extraWaterPctFromBattery: number;
  recommendedMinBatteryKwh: number;
  hourlyBatterySocPct: number[];
}

interface PreparedSolarHour {
  raw: RawForecastHour;
  solarKwh: number;
  perf: HourlyAwgPerformance;
  dustLocked: boolean;
}

/**
 * Shared SoC simulator for identical PV + Battery hardware dispatched either by NADA L/kWh ranking
 * ("forecast") or a dumb 00:00-06:00 clock priority ("fixed_timer", ignoring forecast and PM10).
 */
function simulateBatteryDispatchMode(
  hourlyPerf: PreparedSolarHour[],
  usableBatteryKwh: number,
  mode: "forecast" | "fixed_timer"
): { liters: number; kwhUsed: number; hourlySocPct: number[] } {
  let socKwh = usableBatteryKwh * 0.5;
  const hourlySocPct: number[] = new Array(hourlyPerf.length).fill(0);
  const dayPlannedKwh = new Array(hourlyPerf.length).fill(0);

  for (const dayIdx of [0, 1]) {
    const start = dayIdx * 24;
    const end = Math.min(hourlyPerf.length, start + 24);
    const daySolarTotal = hourlyPerf
      .slice(start, end)
      .reduce((s, h) => s + h.solarKwh, 0);

    const dayBudget = daySolarTotal * 0.92;
    const candidates = hourlyPerf
      .slice(start, end)
      .map((item, offset) => ({ idx: start + offset, item }))
      .filter((x) => {
        if (!x.item.perf.eligible || x.item.perf.kwhPerHour <= 0) return false;
        return mode === "forecast" ? !x.item.dustLocked : true;
      })
      .sort((a, b) => {
        if (mode === "forecast") {
          return b.item.perf.litersPerKwh - a.item.perf.litersPerKwh;
        }
        const ha = parseInt(a.item.raw.time.slice(11, 13), 10);
        const hb = parseInt(b.item.raw.time.slice(11, 13), 10);
        return (FIXED_NIGHT_RANK.get(ha) ?? 24) - (FIXED_NIGHT_RANK.get(hb) ?? 24);
      });

    let rem = dayBudget;
    for (const c of candidates) {
      if (rem <= 0.01) break;
      const take = Math.min(rem, c.item.perf.kwhPerHour);
      dayPlannedKwh[c.idx] = take;
      rem -= take;
    }
  }

  let liters = 0;
  let kwhUsed = 0;

  for (let i = 0; i < hourlyPerf.length; i++) {
    const h = hourlyPerf[i];
    const desired = dayPlannedKwh[i];
    const allowDustRun = mode === "fixed_timer" || !h.dustLocked;

    if (h.solarKwh >= desired) {
      const surplus = h.solarKwh - desired;
      socKwh = Math.min(usableBatteryKwh, socKwh + surplus * BATTERY_ROUND_TRIP_EFF);
      if (desired > 0 && h.perf.kwhPerHour > 0 && allowDustRun) {
        kwhUsed += desired;
        liters += h.perf.litersPerHour * (desired / h.perf.kwhPerHour);
      }
    } else {
      const deficit = desired - h.solarKwh;
      const drawn = Math.min(socKwh, deficit);
      socKwh -= drawn;
      const actualLoad = h.solarKwh + drawn;
      if (actualLoad > 0 && allowDustRun && h.perf.eligible && h.perf.kwhPerHour > 0) {
        const capped = Math.min(actualLoad, h.perf.kwhPerHour);
        kwhUsed += capped;
        liters += h.perf.litersPerHour * (capped / h.perf.kwhPerHour);
      }
    }

    hourlySocPct[i] =
      usableBatteryKwh > 0 ? Math.round((socKwh / usableBatteryKwh) * 100) : 0;
  }

  return { liters, kwhUsed, hourlySocPct };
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

  const hourlyPerf: PreparedSolarHour[] = hours.map((h) => ({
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

  // Strategy C: Equal-CAPEX PV-Only (1 AWG unit — spend battery budget on extra PV panels, 0 bat)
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

  // Strategy B1 (NADA Forecast) vs B2 (Same PV+Battery + Dumb 00:00–06:00 Timer)
  const forecastRun = simulateBatteryDispatchMode(hourlyPerf, usableBatteryKwh, "forecast");
  const timerRun = simulateBatteryDispatchMode(hourlyPerf, usableBatteryKwh, "fixed_timer");

  const nightShiftLiters = forecastRun.liters;
  const nightShiftKwhUsed = forecastRun.kwhUsed;
  const batteryFixedTimerLiters = timerRun.liters;
  const batteryFixedTimerKwhUsed = timerRun.kwhUsed;

  const nightShiftDustLockedHours = hourlyPerf.filter((h) => h.dustLocked).length;
  const extraLitersFromBattery = Math.max(0, nightShiftLiters - directMiddayLiters);
  const extraWaterPctFromBattery =
    directMiddayLiters > 0
      ? Math.round((extraLitersFromBattery / directMiddayLiters) * 1000) / 10
      : 0;

  const forecastVsTimerOnBatteryPct =
    batteryFixedTimerLiters > 0
      ? Math.round(
          ((nightShiftLiters - batteryFixedTimerLiters) / batteryFixedTimerLiters) * 1000
        ) / 10
      : 0;

  const gainVsEqualCapexPvOnlyPct =
    equalCapexPvOnlyLiters > 0
      ? Math.round(((nightShiftLiters - equalCapexPvOnlyLiters) / equalCapexPvOnlyLiters) * 1000) /
        10
      : nightShiftLiters > 0
      ? 100
      : 0;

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
    batteryFixedTimerLiters: Math.round(batteryFixedTimerLiters * 10) / 10,
    batteryFixedTimerKwhUsed: Math.round(batteryFixedTimerKwhUsed * 10) / 10,
    forecastVsTimerOnBatteryPct,
    nightShiftDustLockedHours,
    extraLitersFromBattery: Math.round(extraLitersFromBattery * 10) / 10,
    extraWaterPctFromBattery,
    recommendedMinBatteryKwh,
    hourlyBatterySocPct: forecastRun.hourlySocPct,
  };
}

export interface FleetSizingRecommendation {
  unitsNeeded: number;
  expectedDailyLitersPerUnit: number;
  totalDailyKwhNeeded: number;
  recommendedPvKwp: number;
  pvAreaM2: number;
  recommendedBatteryKwh: number;
  nightSharePct: number;
  secAnchorKwhPerL: number;
  nightShiftGainPct: number;
  awgCapexAed: number;
  pvCapexAed: number;
  batteryCapexAed: number;
  estimatedCapexAed: number;
  annualizedCostAed: number;
  estimatedOffGridLcowAedPerL: number;
  estimatedGridLcowAedPerL: number;
  winterLcowAedPerL: number;
  summerLcowAedPerL: number;
  bottledWaterPaybackYears: number | null;
}

/**
 * Recommends fleet count + solar PV + LiFePO4 battery sizing & full-year 8,760h LCOW
 * (with seasonal Winter/Summer spread from 2025 ERA5) for a target daily demand.
 */
export function recommendOffGridSystem(
  targetLitersPerDay: number,
  site: AtlasSite,
  model: AwgModelSpec,
  secAnchorKwhPerL: number = model.ratedSecKwhPerL
): FleetSizingRecommendation {
  const scaleFactor = model.ratedLitersPerDay / 220.0;
  const expectedDailyLitersPerUnit = Math.max(
    1,
    Math.round(site.annualAvgDailyLiters * scaleFactor * 10) / 10
  );
  const unitsNeeded = Math.max(1, Math.ceil(targetLitersPerDay / expectedDailyLitersPerUnit));
  const secMult = Math.max(0.5, secAnchorKwhPerL / Math.max(0.05, model.ratedSecKwhPerL));
  const eff = Math.max(1.0, site.annualAvgLitersPerKwh / secMult);
  const totalDailyKwhNeeded = Math.round((targetLitersPerDay / eff) * 10) / 10;

  const peakSun = Math.max(4.5, site.meanPeakSunHours || 5.8);
  const recommendedPvKwp =
    Math.round(
      (totalDailyKwhNeeded / (peakSun * DESERT_PV_PERFORMANCE_RATIO * BATTERY_ROUND_TRIP_EFF)) *
        10
    ) / 10;
  const pvAreaM2 = Math.max(5, Math.round(recommendedPvKwp * PV_AREA_M2_PER_KWP));

  const rhRatio = site.nighttimeMeanRhPct / Math.max(15, site.daytimeMeanRhPct);
  const nightShare = rhRatio > 1.3 ? 0.85 : 0.45;
  const nightSharePct = Math.round(nightShare * 100);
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

  // Scale Winter (Nov-Mar) & Summer (May-Sep) LCOW proportionally from verified 8,760h ratios
  const baseAnnual = site.offGridAnnual8760?.annualOffGridLcowAedPerL ?? econ.offGridLcowAedPerL;
  const winterRatio = site.offGridAnnual8760
    ? site.offGridAnnual8760.winterLcowAedPerL / Math.max(0.01, baseAnnual)
    : 1.05;
  const summerRatio = site.offGridAnnual8760
    ? site.offGridAnnual8760.summerLcowAedPerL / Math.max(0.01, baseAnnual)
    : 0.95;

  return {
    unitsNeeded,
    expectedDailyLitersPerUnit,
    totalDailyKwhNeeded,
    recommendedPvKwp,
    pvAreaM2,
    recommendedBatteryKwh,
    nightSharePct,
    secAnchorKwhPerL,
    nightShiftGainPct: site.backtest?.gainVsNaiveEqualEnergyPct ?? 0,
    awgCapexAed: econ.awgCapexAed,
    pvCapexAed: econ.pvCapexAed,
    batteryCapexAed: econ.batteryCapexAed,
    estimatedCapexAed: econ.totalCapexAed,
    annualizedCostAed: econ.annualizedCostAed,
    estimatedOffGridLcowAedPerL: econ.offGridLcowAedPerL,
    estimatedGridLcowAedPerL: econ.gridLcowAedPerL,
    winterLcowAedPerL: Math.round(econ.offGridLcowAedPerL * winterRatio * 100) / 100,
    summerLcowAedPerL: Math.round(econ.offGridLcowAedPerL * summerRatio * 100) / 100,
    bottledWaterPaybackYears: econ.bottledWaterPaybackYears,
  };
}
