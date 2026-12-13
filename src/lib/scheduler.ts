import type { AwgModelSpec } from "./awgModels";
import { estimateHourlyAwgPerformance } from "./psychrometrics";

/**
 * Cited Public Impact Constants:
 * - ADDC Residential/General Tariff Reference: AED 0.294 / kWh (Abu Dhabi Distribution Co.)
 * - UAE Grid Emission Factor: 0.404 kg CO2e / kWh (MOCCAE / EWEC published factor)
 * - Bottled Water Displacement: 500 mL PET bottle = 0.5 L (12 g PET resin per bottle)
 */
export const UAE_GRID_CO2_KG_PER_KWH = 0.404;
export const ADDC_TARIFF_AED_PER_KWH = 0.294;
export const BOTTLE_VOLUME_L = 0.5;

export interface RawForecastHour {
  time: string; // ISO local "YYYY-MM-DDTHH:MM"
  tempC: number;
  rhPct: number;
  dewPointC: number;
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
  eligible: boolean;
  reasonIfIneligible: string;
  absHumidityGm3: number;
  potentialLiters: number;
  potentialKwh: number;
  litersPerKwh: number;
  secKwhPerLiter: number;
  status: HourDecisionStatus;
  scheduledFraction: number; // 0..1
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

export interface NaiveComparisonSummary {
  totalLiters: number;
  totalKwh: number;
  avgLitersPerKwh: number;
  activeHours: number;
  dustExposureHours: number;
  electricityCostAed: number;
  efficiencyGainPct: number;
  kwhSaved: number;
  aedSaved: number;
  co2AvoidedKg: number;
}

export interface SchedulerResult {
  hours: ScheduledHour[];
  windows: RunWindowBlock[];
  smart: ScheduleSummary;
  naive: NaiveComparisonSummary;
}

/**
 * Exact Unit/Fractional Knapsack Scheduler per 24-hour day:
 * Maximizes water harvested (L) subject to:
 *   1. PM10 < pm10Threshold (Dust Lockout protects HEPA/intake filters & condensate hygiene)
 *   2. T >= model.minTempC, RH >= model.minRhPct, DewPoint > CoilTemp (Psychrometric feasibility)
 *   3. Sum(kWh) <= dailyEnergyBudgetKwh (Greedy descending sort by L/kWh is globally optimal
 *      for linear fractional knapsack, choosing the cleanest, most humid hours first).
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

  // Optimize each 24-hour day independently so budget applies per day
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

  // Group contiguous SCHEDULED_ON hours into actionable operator windows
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

  // Smart schedule totals
  const totalLiters = hours.reduce((s, h) => s + h.harvestedLiters, 0);
  const totalKwh = hours.reduce((s, h) => s + h.usedKwh, 0);
  const avgLitersPerKwh = totalKwh > 0 ? totalLiters / totalKwh : 0;

  const smart: ScheduleSummary = {
    totalLiters: Math.round(totalLiters * 10) / 10,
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

  // Naive 24/7 continuous run baseline (runs ALL psychrometrically eligible hours blindly, ignoring dust & energy efficiency)
  const naiveEligible = hours.filter((h) => h.eligible);
  const naiveLiters = naiveEligible.reduce((s, h) => s + h.potentialLiters, 0);
  const naiveKwh = naiveEligible.reduce((s, h) => s + h.potentialKwh, 0);
  const naiveAvgEff = naiveKwh > 0 ? naiveLiters / naiveKwh : 0;
  const naiveDustHours = naiveEligible.filter((h) => h.pm10 >= pm10LockoutThreshold).length;

  const efficiencyGainPct =
    naiveAvgEff > 0
      ? Math.round(((avgLitersPerKwh - naiveAvgEff) / naiveAvgEff) * 1000) / 10
      : 0;
  const kwhSaved = Math.max(0, Math.round((naiveKwh - totalKwh) * 10) / 10);

  const naive: NaiveComparisonSummary = {
    totalLiters: Math.round(naiveLiters * 10) / 10,
    totalKwh: Math.round(naiveKwh * 10) / 10,
    avgLitersPerKwh: Math.round(naiveAvgEff * 100) / 100,
    activeHours: naiveEligible.length,
    dustExposureHours: naiveDustHours,
    electricityCostAed: Math.round(naiveKwh * ADDC_TARIFF_AED_PER_KWH * 100) / 100,
    efficiencyGainPct: Math.max(0, efficiencyGainPct),
    kwhSaved,
    aedSaved: Math.round(kwhSaved * ADDC_TARIFF_AED_PER_KWH * 100) / 100,
    co2AvoidedKg: Math.round(kwhSaved * UAE_GRID_CO2_KG_PER_KWH * 10) / 10,
  };

  return { hours, windows, smart, naive };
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
      `💧 *تقرير ندى (NADA) لتشغيل مولدات المياه الجوية — ${siteName}*\n` +
      `الجهاز: ${modelName}\n` +
      `الإنتاج المتوقع (٤٨ ساعة): *${result.smart.totalLiters} لتر*\n` +
      `الكفاءة الذكية: *${result.smart.avgLitersPerKwh} لتر/كيلوواط ساعة* (+${result.naive.efficiencyGainPct}% مقارنة بالتشغيل المستمر)\n` +
      `حماية الفلاتر: إغلاق تلقائي لـ *${result.smart.dustLockoutHours} ساعة* عوالق غبار PM₁₀\n\n` +
      `🕒 *أفضل أوقات التشغيل:*\n• ${winText}\n\n` +
      `البيانات: Open-Meteo & CAMS | هاكاثون تطوير الظفرة ٢٠٢٦`
    );
  }

  return (
    `💧 *NADA (ندى) Atmospheric Water Run Plan — ${siteName}*\n` +
    `Unit: ${modelName}\n` +
    `48h Harvest Forecast: *${result.smart.totalLiters} L* (${result.smart.bottlesAvoided500ml.toLocaleString()} × 500mL bottles displaced)\n` +
    `Smart Yield Efficiency: *${result.smart.avgLitersPerKwh} L/kWh* (+${result.naive.efficiencyGainPct}% vs 24/7 run)\n` +
    `Filter Protection: *${result.smart.dustLockoutHours} high-PM₁₀ hours* locked out\n\n` +
    `🕒 *Recommended Run Windows:*\n• ${winText}\n\n` +
    `Source: Live Open-Meteo & CAMS | Tatweer Hackathon 2026`
  );
}
