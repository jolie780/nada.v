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

export const WATER_BENCHMARKS_AED_PER_L = {
  bottledMin: 1.0,
  bottledMid: 1.4,
  bottledMax: 2.0,
  truckedMin: 0.05,
  truckedMax: 0.12,
  farmRoMin: 0.02,
  farmRoMax: 0.05,
} as const;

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
