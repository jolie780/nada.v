/**
 * Indicative UAE Off-Grid Solar + AWG Economics & Levelized Cost of Water (LCOW).
 *
 * All CAPEX figures are transparent, editable planning estimates (not official Ma Hawa commercial quotes).
 * Water cost benchmarks reflect typical UAE market ranges so planners can see honestly where AWGs
 * make economic sense (replacing bottled or remote trucked potable water) vs. where they do not
 * (bulk brackish farm RO irrigation).
 */

export interface EconomicsAssumptions {
  pvCostAedPerKwp: number;
  batteryCostAedPerKwh: number;
  pvAndAwgLifeYears: number;
  batteryLifeYears: number;
  annualOmPctOfCapex: number;
  gridTariffAedPerKwh: number;
  awgCapexAedByModel: Record<string, number>;
}

export const DEFAULT_UAE_ECONOMICS: EconomicsAssumptions = {
  pvCostAedPerKwp: 3200, // Commercial desert PV installed estimate (~AED 2,800–3,600/kWp)
  batteryCostAedPerKwh: 1350, // LiFePO4 rack storage estimate (~AED 1,100–1,600/kWh)
  pvAndAwgLifeYears: 10,
  batteryLifeYears: 7,
  annualOmPctOfCapex: 0.04, // ~4%/yr: HEPA/pre-filters, UV lamp, mineral cartridge, PV washing
  gridTariffAedPerKwh: 0.294, // ADDC tariff reference (AED/kWh)
  awgCapexAedByModel: {
    "genny-30": 12000, // Indicative planning estimate for 30 L/day class
    "gen-m1": 55000, // Indicative planning estimate for 220 L/day commercial unit
    "gen-m-pro": 165000, // Indicative planning estimate for 900 L/day unit
    "gen-l": 620000, // Indicative planning estimate for 6,000 L/day plant
  },
};

import { COIL_TEMP_C, barometricPressureKpa, humidityRatioKgPerKg } from "./psychrometrics";
import type { AtlasSite } from "./types";

export const WATER_BENCHMARKS_AED_PER_L = {
  bottledMin: 1.0,
  bottledMid: 1.4,
  bottledMax: 2.0,
  dispenser5GalMin: 0.42, // Al Ain Water 5-gal (18.9 L) promo bundle (20+5 for AED 200 = AED 8/jug, alainwater.com, checked 15 Dec 2026)
  dispenser5GalMax: 0.63, // Standard 5-gal (18.9 L) delivery: Al Ain AED 10–11, Oasis AED 11 (ouroasis.com), Mai Dubai AED 10–12/jug (checked 15 Dec 2026)
  truckedMin: 0.05,
  truckedMax: 0.12,
  farmRoMin: 0.02,
  farmRoMax: 0.05,
} as const;

export interface SensitivityScenario {
  id: string;
  labelEn: string;
  labelAr: string;
  secAnchorKwhPerL: number;
  capexChangeLabelEn: string;
  capexChangeLabelAr: string;
  dalmaLcowAedPerL: number;
  mezairaaLcowAedPerL: number;
  shahLcowAedPerL: number;
  rankPreservedPct: number;
  rankNoteEn: string;
  rankNoteAr: string;
}

export interface LcowBreakdown {
  awgCapexAed: number;
  pvCapexAed: number;
  batteryCapexAed: number;
  totalCapexAed: number;
  annualizedCostAed: number;
  offGridLcowAedPerL: number;
  gridLcowAedPerL: number;
  bottledWaterPaybackYears: number | null;
}

export function getIndicativeAwgCapex(
  modelId: string,
  assumptions?: Partial<EconomicsAssumptions>
): number {
  const map = assumptions?.awgCapexAedByModel ?? DEFAULT_UAE_ECONOMICS.awgCapexAedByModel;
  return map[modelId] ?? DEFAULT_UAE_ECONOMICS.awgCapexAedByModel["gen-m1"];
}

/**
 * Computes the PV array size (kWp, 0 kWh battery) purchasable for the EXACT SAME AED budget
 * as a Solar + Battery system — eliminating the unequal-hardware straw man.
 */
export function computeEqualCapexPvOnlyKwp(
  pvKwp: number,
  batteryKwh: number,
  assumptions?: Partial<EconomicsAssumptions>
): number {
  const pvCost = assumptions?.pvCostAedPerKwp ?? DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp;
  const batCost = assumptions?.batteryCostAedPerKwh ?? DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh;
  if (pvCost <= 0) return pvKwp;
  const extraPvKwp = (Math.max(0, batteryKwh) * batCost) / pvCost;
  return Math.round((Math.max(0, pvKwp) + extraPvKwp) * 100) / 100;
}

/**
 * Computes straight-line annualized system cost and Levelized Cost of Water (AED/L).
 */
export function computeLcowBreakdown(params: {
  awgUnits: number;
  modelId: string;
  pvKwp: number;
  batteryKwh: number;
  annualLiters: number;
  annualKwh?: number;
  assumptions?: Partial<EconomicsAssumptions>;
}): LcowBreakdown {
  const cfg = { ...DEFAULT_UAE_ECONOMICS, ...params.assumptions };
  const unitCapex = getIndicativeAwgCapex(params.modelId, cfg);
  const awgCapexAed = Math.max(1, params.awgUnits) * unitCapex;
  const pvCapexAed = Math.max(0, params.pvKwp) * cfg.pvCostAedPerKwp;
  const batteryCapexAed = Math.max(0, params.batteryKwh) * cfg.batteryCostAedPerKwh;
  const totalCapexAed = awgCapexAed + pvCapexAed + batteryCapexAed;

  const annualizedCostAed =
    (awgCapexAed + pvCapexAed) / cfg.pvAndAwgLifeYears +
    batteryCapexAed / cfg.batteryLifeYears +
    totalCapexAed * cfg.annualOmPctOfCapex;

  const safeAnnualLiters = Math.max(1, params.annualLiters);
  const offGridLcowAedPerL =
    params.annualLiters > 0 ? Math.round((annualizedCostAed / safeAnnualLiters) * 1000) / 1000 : 0;

  // Grid-connected alternative (zero PV/battery CAPEX, ADDC grid tariff on annualKwh)
  const estAnnualKwh = params.annualKwh ?? params.annualLiters * 0.25;
  const gridAnnualizedCostAed =
    awgCapexAed / cfg.pvAndAwgLifeYears +
    awgCapexAed * cfg.annualOmPctOfCapex +
    estAnnualKwh * cfg.gridTariffAedPerKwh;
  const gridLcowAedPerL =
    params.annualLiters > 0
      ? Math.round((gridAnnualizedCostAed / safeAnnualLiters) * 1000) / 1000
      : 0;

  // Simple payback vs AED 1.20/L conservative bottled potable water benchmark
  const annualBottledSavings =
    params.annualLiters * 1.2 - totalCapexAed * cfg.annualOmPctOfCapex;
  const bottledWaterPaybackYears =
    annualBottledSavings > 100 && params.annualLiters > 0
      ? Math.round((totalCapexAed / annualBottledSavings) * 10) / 10
      : null;

  return {
    awgCapexAed: Math.round(awgCapexAed),
    pvCapexAed: Math.round(pvCapexAed),
    batteryCapexAed: Math.round(batteryCapexAed),
    totalCapexAed: Math.round(totalCapexAed),
    annualizedCostAed: Math.round(annualizedCostAed),
    offGridLcowAedPerL,
    gridLcowAedPerL,
    bottledWaterPaybackYears,
  };
}

function spearmanRankPct(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 100;
  const toRanks = (arr: number[]) => {
    const sorted = arr
      .map((val, idx) => ({ val, idx }))
      .sort((a, b) => a.val - b.val);
    const ranks = new Array<number>(n);
    sorted.forEach((item, r) => {
      ranks[item.idx] = r + 1;
    });
    return ranks;
  };
  const rx = toRanks(xs);
  const ry = toRanks(ys);
  let d2 = 0;
  for (let i = 0; i < n; i++) {
    d2 += (rx[i] - ry[i]) ** 2;
  }
  const rho = 1 - (6 * d2) / (n * (n * n - 1));
  return Math.round(Math.max(0, rho) * 1000) / 10;
}

function computeCoilYieldRatio(site: AtlasSite, newCoilTempC: number): number {
  const pKpa = barometricPressureKpa(site.elevationM);
  const wCoilBase = humidityRatioKgPerKg(COIL_TEMP_C, 100, pKpa);
  const wCoilNew = humidityRatioKgPerKg(newCoilTempC, 100, pKpa);
  let sumBase = 0;
  let sumNew = 0;
  for (const m of site.monthly) {
    const wIn = humidityRatioKgPerKg(m.meanTempC, m.meanRhPct, pKpa);
    sumBase += Math.max(0, wIn - wCoilBase);
    sumNew += Math.max(0, wIn - wCoilNew);
  }
  if (sumBase <= 1e-6) return 1.0;
  return Math.max(0.05, sumNew / sumBase);
}

/**
 * Evaluates full-year GEN-M1 Off-Grid LCOW & Spearman ranking stability across uniform efficiency/CAPEX
 * shifts (0.20->0.40 kWh/L, +-25% CAPEX) AND genuinely non-uniform evaporator coil temperature
 * shifts (T_coil = 6.0C & 9.0C), which penalize arid inland desert sites faster than coastal islands.
 */
export function computeSensitivityMatrix(
  sites: AtlasSite[],
  modelScaleFactor = 1.0
): SensitivityScenario[] {
  const baselineYields = sites.map((s) => s.annualTotalLitersGenM1 * modelScaleFactor);

  const scenarios: Array<{
    id: string;
    labelEn: string;
    labelAr: string;
    secAnchor: number;
    coilTempC?: number;
    yieldMult: number;
    pvCost: number;
    batCost: number;
    capexLabelEn: string;
    capexLabelAr: string;
    rankNoteEn: string;
    rankNoteAr: string;
  }> = [
    {
      id: "base-020",
      labelEn: "Vendor Ref Anchor (0.20 kWh/L, T_coil=2.5°C)",
      labelAr: "المرجع المنشور (0.20 ك.و.س/لتر، ملف 2.5°C)",
      secAnchor: 0.2,
      yieldMult: 1.0,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh,
      capexLabelEn: "Baseline CAPEX (100%)",
      capexLabelAr: "التكلفة الأساسية (١٠٠٪)",
      rankNoteEn: "Reference baseline",
      rankNoteAr: "المرجع الأساسي",
    },
    {
      id: "sec-030",
      labelEn: "Moderate Field Efficiency (0.30 kWh/L)",
      labelAr: "كفاءة ميدانية متوسطة (0.30 ك.و.س/لتر)",
      secAnchor: 0.3,
      yieldMult: 0.2 / 0.3,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh,
      capexLabelEn: "Fixed PV+Bat (-33% L/yr)",
      capexLabelAr: "نفس الطاقة الشمسية (-٣٣٪ إنتاج)",
      rankNoteEn: "Uniform scale (insensitivity only)",
      rankNoteAr: "تحجيم موحد (حساسية بسيطة)",
    },
    {
      id: "sec-040",
      labelEn: "Conservative Field Efficiency (0.40 kWh/L)",
      labelAr: "كفاءة متحفظة (0.40 ك.و.س/لتر)",
      secAnchor: 0.4,
      yieldMult: 0.2 / 0.4,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh,
      capexLabelEn: "Fixed PV+Bat (-50% L/yr)",
      capexLabelAr: "نفس الطاقة الشمسية (-٥٠٪ إنتاج)",
      rankNoteEn: "Uniform scale (insensitivity only)",
      rankNoteAr: "تحجيم موحد (حساسية بسيطة)",
    },
    {
      id: "coil-6c",
      labelEn: "Non-Uniform Warm Coil Shift (T_coil = 6.0°C)",
      labelAr: "تغير غير موحد: ملف تبريد أدفأ (6.0°C)",
      secAnchor: 0.24,
      coilTempC: 6.0,
      yieldMult: 1.0,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh,
      capexLabelEn: "Site-dependent ΔW loss",
      capexLabelAr: "خسارة رطوبة متباينة حسب الموقع",
      rankNoteEn: "Non-uniform psychrometric test",
      rankNoteAr: "اختبار غير موحد للمنحنى",
    },
    {
      id: "coil-9c",
      labelEn: "Non-Uniform Hot-Coil Stress (T_coil = 9.0°C)",
      labelAr: "إجهاد غير موحد: ملف تبريد مرتفع (9.0°C)",
      secAnchor: 0.3,
      coilTempC: 9.0,
      yieldMult: 1.0,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh,
      capexLabelEn: "Hits dry desert faster than coast",
      capexLabelAr: "يضرب الصحراء الجافة أسرع من الساحل",
      rankNoteEn: "Non-uniform psychrometric test",
      rankNoteAr: "اختبار غير موحد للمنحنى",
    },
    {
      id: "capex-low",
      labelEn: "Lower Solar + Battery Cost (-25%)",
      labelAr: "انخفاض أسعار الألواح والبطاريات (-٢٥٪)",
      secAnchor: 0.2,
      yieldMult: 1.0,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp * 0.75,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh * 0.75,
      capexLabelEn: "PV 2,400 / Bat 1,013 AED",
      capexLabelAr: "PV ٢,٤٠٠ / بطارية ١,٠١٣",
      rankNoteEn: "Uniform cost shift",
      rankNoteAr: "تحجيم موحد للتكلفة",
    },
    {
      id: "capex-high",
      labelEn: "Higher Remote Installation CAPEX (+25%)",
      labelAr: "ارتفاع تكلفة التركيب النائي (+٢٥٪)",
      secAnchor: 0.2,
      yieldMult: 1.0,
      pvCost: DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp * 1.25,
      batCost: DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh * 1.25,
      capexLabelEn: "PV 4,000 / Bat 1,688 AED",
      capexLabelAr: "PV ٤,٠٠٠ / بطارية ١,٦٨٨",
      rankNoteEn: "Uniform cost shift",
      rankNoteAr: "تحجيم موحد للتكلفة",
    },
  ];

  const baseLcows = sites.map((s) =>
    s.offGridAnnual8760
      ? s.offGridAnnual8760.annualOffGridLcowAedPerL
      : computeLcowBreakdown({
          awgUnits: 1,
          modelId: "gen-m1",
          pvKwp: 4.5,
          batteryKwh: 18,
          annualLiters: Math.max(1, s.annualTotalLitersGenM1 * 0.65),
        }).offGridLcowAedPerL
  );

  return scenarios.map((sc) => {
    const scenarioLcows = sites.map((s) => {
      const baselineBaseCost =
        (DEFAULT_UAE_ECONOMICS.awgCapexAedByModel["gen-m1"] +
          4.5 * DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp) /
          10 +
        (18 * DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh) / 7 +
        (DEFAULT_UAE_ECONOMICS.awgCapexAedByModel["gen-m1"] +
          4.5 * DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp +
          18 * DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh) *
          0.04;
      const baseAnnualL = s.offGridAnnual8760
        ? baselineBaseCost / Math.max(0.01, s.offGridAnnual8760.annualOffGridLcowAedPerL)
        : Math.max(1, s.annualTotalLitersGenM1 * 0.65);

      const siteYieldMult =
        sc.coilTempC !== undefined ? computeCoilYieldRatio(s, sc.coilTempC) : sc.yieldMult;

      const econ = computeLcowBreakdown({
        awgUnits: 1,
        modelId: "gen-m1",
        pvKwp: 4.5,
        batteryKwh: 18,
        annualLiters: baseAnnualL * siteYieldMult * modelScaleFactor,
        assumptions: {
          pvCostAedPerKwp: sc.pvCost,
          batteryCostAedPerKwh: sc.batCost,
        },
      });
      return econ.offGridLcowAedPerL;
    });

    const getLcow = (id: string) => {
      const idx = sites.findIndex((s) => s.id === id);
      return idx >= 0 ? scenarioLcows[idx] : baselineYields[0] > 0 ? scenarioLcows[0] : 0;
    };

    return {
      id: sc.id,
      labelEn: sc.labelEn,
      labelAr: sc.labelAr,
      secAnchorKwhPerL: sc.secAnchor,
      capexChangeLabelEn: sc.capexLabelEn,
      capexChangeLabelAr: sc.capexLabelAr,
      dalmaLcowAedPerL: Number(getLcow("dalma").toFixed(2)),
      mezairaaLcowAedPerL: Number(getLcow("mezairaa").toFixed(2)),
      shahLcowAedPerL: Number(getLcow("shah").toFixed(2)),
      rankPreservedPct: spearmanRankPct(baseLcows, scenarioLcows),
      rankNoteEn: sc.rankNoteEn,
      rankNoteAr: sc.rankNoteAr,
    };
  });
}
