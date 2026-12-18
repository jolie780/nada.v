import type { AwgModelSpec } from "./awgModels";
import { MODEL_UNCERTAINTY_PCT, estimateHourlyAwgPerformance } from "./psychrometrics";

/**
 * Cited Public Impact Constants:
 * - ADDC Residential/General Tariff Reference: AED 0.294 / kWh (Abu Dhabi Distribution Co.)
 * - UAE Grid Emission Factor: 0.404 kg CO2e / kWh (MOCCAE / EWEC published factor)
 * - Bottled Water Displacement: 500 mL PET bottle = 0.5 L
 */
export const UAE_GRID_CO2_KG_PER_KWH = 0.404;
export const ADDC_TARIFF_AED_PER_KWH = 0.294;
export const BOTTLE_VOLUME_L = 0.5;

export interface RawForecastHour {
  time: string;
  tempC: number;
  rhPct: number;
  dewPointC: number;
  solarWm2?: number;
  pm10: number;
  pm25: number;
  dust: number;
}

export type HourDecisionStatus =
  | "SCHEDULED_ON"
  | "STANDBY_ECON"
  | "DUST_LOCKOUT"
  | "BELOW_CUTOFF";

export interface ScheduledHour extends RawForecastHour {
  hourIndex: number;
  dayIndex: 0 | 1;
  solarWm2: number;
  eligible: boolean;
  reasonIfIneligible: string;
  absHumidityGm3: number;
  potentialLiters: number;
  potentialKwh: number;
  litersPerKwh: number;
  secKwhPerLiter: number;
  status: HourDecisionStatus;
  scheduledFraction: number;
  harvestedLiters: number;
  usedKwh: number;
}

export interface RunWindowBlock {
  dayIndex: 0 | 1;
  startTime: string;
  endTime: string;
  hoursCount: number;
  expectedLiters: number;
  expectedKwh: number;
  avgLitersPerKwh: number;
}

export interface ScheduleSummary {
  totalLiters: number;
  litersLow: number;
  litersHigh: number;
  totalKwh: number;
  avgLitersPerKwh: number;
  avgSecKwhPerL: number;
  activeHours: number;
  dustLockoutHours: number;
  belowCutoffHours: number;
  standbyHours: number;
  bottlesAvoided500ml: number;
  electricityCostAed: number;
  gridCo2Kg: number;
}

export interface EqualEnergyNaiveSummary {
  totalLiters: number;
  totalKwh: number;
  avgLitersPerKwh: number;
  activeHours: number;
  dustExposureHours: number;
  extraLitersWithNada: number;
  extraWaterPct: number;
}

export interface FixedNightTimerSummary {
  totalLiters: number;
  totalKwh: number;
  avgLitersPerKwh: number;
  dustExposureHours: number;
  deltaVsFixedTimerLiters: number;
  deltaVsFixedTimerPct: number;
}

export interface MaxUnconstrainedSummary {
  totalLiters: number;
  totalKwh: number;
  avgLitersPerKwh: number;
  activeHours: number;
  dustExposureHours: number;
  electricityCostAed: number;
}

export interface TradeoffPoint {
  budgetKwhPerDay: number;
  nadaLiters: number;
  naiveEqualEnergyLiters: number;
}

export interface SchedulerResult {
  hours: ScheduledHour[];
  windows: RunWindowBlock[];
  smart: ScheduleSummary;
  naiveEqualEnergy: EqualEnergyNaiveSummary;
  fixedNightTimer: FixedNightTimerSummary;
  maxUnconstrained: MaxUnconstrainedSummary;
}

/**
 * Exact Fractional Knapsack Optimizer per 24-hour day, paired with an honest
 * apples-to-apples Equal-Energy Daytime Baseline (same kWh budget spent starting at 08:00).
 */
export function runOptimalAwgSchedule(
  rawHours: RawForecastHour[],
  elevationM: number,
  model: AwgModelSpec,
  dailyEnergyBudgetKwh: number,
  pm10LockoutThreshold: number
): SchedulerResult {
  const hours: ScheduledHour[] = rawHours.slice(0, 48).map((raw, idx) => {
    const perf = estimateHourlyAwgPerformance(
      raw.tempC,
      raw.rhPct,
      elevationM,
      model
    );
    const dayIndex: 0 | 1 = idx < 24 ? 0 : 1;
    const isDustLocked = raw.pm10 >= pm10LockoutThreshold;

    let initialStatus: HourDecisionStatus = "BELOW_CUTOFF";
    if (isDustLocked) {
      initialStatus = "DUST_LOCKOUT";
    } else if (perf.eligible) {
      initialStatus = "STANDBY_ECON";
    }

    return {
      ...raw,
      solarWm2: raw.solarWm2 ?? 0,
      hourIndex: idx,
      dayIndex,
      eligible: perf.eligible,
      reasonIfIneligible: perf.reasonIfIneligible,
      absHumidityGm3: perf.absHumidityGm3,
      potentialLiters: perf.litersPerHour,
      potentialKwh: perf.kwhPerHour,
      litersPerKwh: perf.litersPerKwh,
      secKwhPerLiter: perf.secKwhPerLiter,
      status: initialStatus,
      scheduledFraction: 0,
      harvestedLiters: 0,
      usedKwh: 0,
    };
  });

  // 1. NADA Optimal Dispatch per 24h day (descending L/kWh, dust-locked hours excluded)
  for (const day of [0, 1] as const) {
    const dayCandidates = hours
      .filter((h) => h.dayIndex === day && h.status === "STANDBY_ECON" && h.potentialKwh > 0)
      .sort((a, b) => b.litersPerKwh - a.litersPerKwh);

    let remainingKwh = Math.max(0, dailyEnergyBudgetKwh);
    for (const h of dayCandidates) {
      if (remainingKwh <= 0.001) break;
      if (h.potentialKwh <= remainingKwh) {
        h.scheduledFraction = 1;
        h.status = "SCHEDULED_ON";
        h.usedKwh = h.potentialKwh;
        h.harvestedLiters = h.potentialLiters;
        remainingKwh -= h.potentialKwh;
      } else {
        const frac = remainingKwh / h.potentialKwh;
        h.scheduledFraction = Math.round(frac * 100) / 100;
        h.status = "SCHEDULED_ON";
        h.usedKwh = Math.round(remainingKwh * 1000) / 1000;
        h.harvestedLiters = Math.round(h.potentialLiters * frac * 100) / 100;
        remainingKwh = 0;
      }
    }
  }

  // 2. Group contiguous SCHEDULED_ON windows
  const windows: RunWindowBlock[] = [];
  let curBlock: ScheduledHour[] = [];
  const flushBlock = () => {
    if (curBlock.length === 0) return;
    const sumL = curBlock.reduce((s, h) => s + h.harvestedLiters, 0);
    const sumK = curBlock.reduce((s, h) => s + h.usedKwh, 0);
    windows.push({
      dayIndex: curBlock[0].dayIndex,
      startTime: curBlock[0].time,
      endTime: curBlock[curBlock.length - 1].time,
      hoursCount: curBlock.length,
      expectedLiters: Math.round(sumL * 10) / 10,
      expectedKwh: Math.round(sumK * 100) / 100,
      avgLitersPerKwh: sumK > 0 ? Math.round((sumL / sumK) * 100) / 100 : 0,
    });
    curBlock = [];
  };

  for (const h of hours) {
    if (h.status === "SCHEDULED_ON") {
      if (curBlock.length > 0 && curBlock[curBlock.length - 1].dayIndex !== h.dayIndex) {
        flushBlock();
      }
      curBlock.push(h);
    } else {
      flushBlock();
    }
  }
  flushBlock();

  const totalLiters = hours.reduce((s, h) => s + h.harvestedLiters, 0);
  const totalKwh = hours.reduce((s, h) => s + h.usedKwh, 0);
  const avgLitersPerKwh = totalKwh > 0 ? totalLiters / totalKwh : 0;
  const uncertFrac = MODEL_UNCERTAINTY_PCT / 100;

  const smart: ScheduleSummary = {
    totalLiters: Math.round(totalLiters * 10) / 10,
    litersLow: Math.round(totalLiters * (1 - uncertFrac) * 10) / 10,
    litersHigh: Math.round(totalLiters * (1 + uncertFrac) * 10) / 10,
    totalKwh: Math.round(totalKwh * 10) / 10,
    avgLitersPerKwh: Math.round(avgLitersPerKwh * 100) / 100,
    avgSecKwhPerL: totalLiters > 0 ? Math.round((totalKwh / totalLiters) * 1000) / 1000 : 0,
    activeHours: hours.filter((h) => h.status === "SCHEDULED_ON").length,
    dustLockoutHours: hours.filter((h) => h.status === "DUST_LOCKOUT").length,
    belowCutoffHours: hours.filter((h) => h.status === "BELOW_CUTOFF").length,
    standbyHours: hours.filter((h) => h.status === "STANDBY_ECON").length,
    bottlesAvoided500ml: Math.round(totalLiters / BOTTLE_VOLUME_L),
    electricityCostAed: Math.round(totalKwh * ADDC_TARIFF_AED_PER_KWH * 100) / 100,
    gridCo2Kg: Math.round(totalKwh * UAE_GRID_CO2_KG_PER_KWH * 10) / 10,
  };

  // 3. Apples-to-Apples Equal-Energy Baseline:
  // Spends the EXACT SAME kWh as NADA per day, starting sequentially at 08:00 daytime solar onset
  // (ignoring PM10 dust lockout and psychrometric ranking).
  let naiveEqLiters = 0;
  let naiveEqKwh = 0;
  let naiveEqHours = 0;
  let naiveEqDust = 0;

  for (const day of [0, 1] as const) {
    const dayActualKwhUsed = hours
      .filter((h) => h.dayIndex === day)
      .reduce((s, h) => s + h.usedKwh, 0);

    const dayHours = hours.filter((h) => h.dayIndex === day && h.eligible && h.potentialKwh > 0);
    // Sort in daytime-first sequential order: 08:00..23:00, then 00:00..07:00
    dayHours.sort((a, b) => {
      const ha = parseInt(a.time.slice(11, 13), 10);
      const hb = parseInt(b.time.slice(11, 13), 10);
      const oa = (ha + 16) % 24;
      const ob = (hb + 16) % 24;
      return oa - ob;
    });

    let rem = dayActualKwhUsed;
    for (const h of dayHours) {
      if (rem <= 0.001) break;
      naiveEqHours++;
      if (h.pm10 >= pm10LockoutThreshold) naiveEqDust++;
      if (h.potentialKwh <= rem) {
        naiveEqLiters += h.potentialLiters;
        naiveEqKwh += h.potentialKwh;
        rem -= h.potentialKwh;
      } else {
        const frac = rem / h.potentialKwh;
        naiveEqLiters += h.potentialLiters * frac;
        naiveEqKwh += rem;
        rem = 0;
      }
    }
  }

  const naiveEqEff = naiveEqKwh > 0 ? naiveEqLiters / naiveEqKwh : 0;
  const extraLiters = Math.max(0, smart.totalLiters - naiveEqLiters);
  const extraWaterPct =
    naiveEqLiters > 0 ? Math.round((extraLiters / naiveEqLiters) * 1000) / 10 : 0;

  const naiveEqualEnergy: EqualEnergyNaiveSummary = {
    totalLiters: Math.round(naiveEqLiters * 10) / 10,
    totalKwh: Math.round(naiveEqKwh * 10) / 10,
    avgLitersPerKwh: Math.round(naiveEqEff * 100) / 100,
    activeHours: naiveEqHours,
    dustExposureHours: naiveEqDust,
    extraLitersWithNada: Math.round(extraLiters * 10) / 10,
    extraWaterPct,
  };

  // 3b. Dumb Fixed Night Timer Baseline (00:00–06:00 priority, zero weather forecast, same kWh)
  const fixedNightPriority = [
    0, 1, 2, 3, 4, 5, 6, 23, 22, 7, 21, 20, 8, 19, 18, 9, 17, 16, 10, 15, 14, 11, 13, 12,
  ];
  const fixedRankIndex = new Map(fixedNightPriority.map((hr, rank) => [hr, rank]));
  let timerLiters = 0;
  let timerKwh = 0;
  let timerDust = 0;

  for (const day of [0, 1] as const) {
    const dayActualKwhUsed = hours
      .filter((h) => h.dayIndex === day)
      .reduce((s, h) => s + h.usedKwh, 0);

    const dayHours = hours.filter((h) => h.dayIndex === day && h.eligible && h.potentialKwh > 0);
    dayHours.sort((a, b) => {
      const ha = parseInt(a.time.slice(11, 13), 10);
      const hb = parseInt(b.time.slice(11, 13), 10);
      return (fixedRankIndex.get(ha) ?? 24) - (fixedRankIndex.get(hb) ?? 24);
    });

    let rem = dayActualKwhUsed;
    for (const h of dayHours) {
      if (rem <= 0.001) break;
      if (h.pm10 >= pm10LockoutThreshold) timerDust++;
      if (h.potentialKwh <= rem) {
        timerLiters += h.potentialLiters;
        timerKwh += h.potentialKwh;
        rem -= h.potentialKwh;
      } else {
        const frac = rem / h.potentialKwh;
        timerLiters += h.potentialLiters * frac;
        timerKwh += rem;
        rem = 0;
      }
    }
  }

  const deltaVsFixedTimerLiters = Math.round((smart.totalLiters - timerLiters) * 10) / 10;
  const deltaVsFixedTimerPct =
    timerLiters > 0 ? Math.round(((smart.totalLiters - timerLiters) / timerLiters) * 1000) / 10 : 0;

  const fixedNightTimer: FixedNightTimerSummary = {
    totalLiters: Math.round(timerLiters * 10) / 10,
    totalKwh: Math.round(timerKwh * 10) / 10,
    avgLitersPerKwh: timerKwh > 0 ? Math.round((timerLiters / timerKwh) * 100) / 100 : 0,
    dustExposureHours: timerDust,
    deltaVsFixedTimerLiters,
    deltaVsFixedTimerPct,
  };

  // 4. Secondary Unconstrained Reference (running all eligible hours regardless of energy/dust)
  const unconstEligible = hours.filter((h) => h.eligible);
  const unconstL = unconstEligible.reduce((s, h) => s + h.potentialLiters, 0);
  const unconstK = unconstEligible.reduce((s, h) => s + h.potentialKwh, 0);
  const maxUnconstrained: MaxUnconstrainedSummary = {
    totalLiters: Math.round(unconstL * 10) / 10,
    totalKwh: Math.round(unconstK * 10) / 10,
    avgLitersPerKwh: unconstK > 0 ? Math.round((unconstL / unconstK) * 100) / 100 : 0,
    activeHours: unconstEligible.length,
    dustExposureHours: unconstEligible.filter((h) => h.pm10 >= pm10LockoutThreshold).length,
    electricityCostAed: Math.round(unconstK * ADDC_TARIFF_AED_PER_KWH * 100) / 100,
  };

  return { hours, windows, smart, naiveEqualEnergy, fixedNightTimer, maxUnconstrained };
}

/**
 * Computes Water-vs-Energy Pareto Trade-Off Curve sweeping daily budgets from 10% to 100%
 * of available daily operating demand — proving NADA dominates Equal-Energy Naive across budgets.
 */
export function computeWaterEnergyTradeoffCurve(
  rawHours: RawForecastHour[],
  elevationM: number,
  model: AwgModelSpec,
  pm10LockoutThreshold: number
): TradeoffPoint[] {
  const maxDailyBudget = Math.max(8, Math.round(model.ratedLitersPerDay * 0.25));
  const points: TradeoffPoint[] = [
    { budgetKwhPerDay: 0, nadaLiters: 0, naiveEqualEnergyLiters: 0 },
  ];
  const steps = 8;

  for (let i = 1; i <= steps; i++) {
    const budget = Math.round(((maxDailyBudget * i) / steps) * 10) / 10;
    const res = runOptimalAwgSchedule(
      rawHours,
      elevationM,
      model,
      budget,
      pm10LockoutThreshold
    );
    points.push({
      budgetKwhPerDay: budget,
      nadaLiters: res.smart.totalLiters,
      naiveEqualEnergyLiters: res.naiveEqualEnergy.totalLiters,
    });
  }
  return points;
}

export function buildWhatsAppSummary(
  siteName: string,
  modelName: string,
  result: SchedulerResult,
  lang: "en" | "ar"
): string {
  const fmtWin = (w: RunWindowBlock) => {
    const startH = w.startTime.slice(11, 16);
    const endHourNum = (parseInt(w.endTime.slice(11, 13), 10) + 1) % 24;
    const endH = `${String(endHourNum).padStart(2, "0")}:00`;
    const dayTag =
      lang === "ar"
        ? w.dayIndex === 0
          ? "اليوم"
          : "غداً"
        : w.dayIndex === 0
        ? "Today"
        : "Tomorrow";
    return `${dayTag} ${startH}–${endH} (${w.expectedLiters} L @ ${w.avgLitersPerKwh} L/kWh)`;
  };

  const winText =
    result.windows.length > 0
      ? result.windows.map(fmtWin).join("\n• ")
      : lang === "ar"
      ? "لا توجد ساعات مناسبة ضمن حد الغبار/الرطوبة الحالي"
      : "No eligible windows within current dust/humidity thresholds";

  if (lang === "ar") {
    return (
      `💧 *خطة تشغيل ندى (NADA) — ${siteName}*\n` +
      `الجهاز: ${modelName}\n` +
      `الإنتاج المتوقع (٤٨ ساعة): *${result.smart.totalLiters} لتر* (±١٥٪)\n` +
      `مقارنة بنفس الطاقة نهاراً: *+${result.naiveEqualEnergy.extraWaterPct}% مياه أكثر*\n` +
      `حماية الفلاتر من التآكل: إغلاق *${result.smart.dustLockoutHours} ساعة* عوالق PM₁₀\n\n` +
      `🕒 *أوقات التشغيل الموصى بها:*\n• ${winText}\n\n` +
      `البيانات: Open-Meteo & CAMS | هاكاثون تطوير الظفرة ٢٠٢٦`
    );
  }

  return (
    `💧 *NADA (ندى) Automated AWG Schedule — ${siteName}*\n` +
    `Unit: ${modelName}\n` +
    `48h Harvest Forecast: *${result.smart.totalLiters} L* (${result.smart.litersLow}–${result.smart.litersHigh} L range)\n` +
    `Equal-Energy Advantage: *+${result.naiveEqualEnergy.extraWaterPct}% more water* vs daytime run at identical ${result.smart.totalKwh} kWh\n` +
    `Filter Wear Guard: *${result.smart.dustLockoutHours} high-PM₁₀ hours* locked out\n\n` +
    `🕒 *Recommended Run Windows:*\n• ${winText}\n\n` +
    `Source: Open-Meteo & CAMS | Tatweer Hackathon 2026`
  );
}
