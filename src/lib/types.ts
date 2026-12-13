export interface MonthlyAtlasStat {
  month: number;
  avgDailyLiters: number;
  avgLitersPerKwh: number;
  meanRhPct: number;
  meanTempC: number;
  peakNightRhPct: number;
  eligibleHoursPerDay: number;
  meanPeakSunHours: number;
}

export interface SiteBacktestStats {
  budgetKwhPerDay: number;
  oracleAnnualLiters: number;
  nadaForecastAnnualLiters: number;
  naiveDaytimeAnnualLiters: number;
  oracleCapturePct: number;
  gainVsNaiveEqualEnergyPct: number;
}

export interface AtlasSite {
  id: string;
  nameEn: string;
  nameAr: string;
  zone: string;
  zoneAr: string;
  lat: number;
  lon: number;
  elevationM: number;
  annualAvgDailyLiters: number;
  annualTotalLitersGenM1: number;
  annualAvgLitersPerKwh: number;
  annualMeanRhPct: number;
  daytimeMeanRhPct: number;
  nighttimeMeanRhPct: number;
  meanPeakSunHours: number;
  annualEligibleHoursPerDay: number;
  backtest: SiteBacktestStats;
  monthly: MonthlyAtlasStat[];
}

export interface AtlasDataset {
  generatedAt: string;
  year: number;
  referenceModel: string;
  backtestAssumptions: string;
  dataSource: string;
  sites: AtlasSite[];
}
