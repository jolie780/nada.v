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
  fixedNightTimerAnnualLiters: number;
  naiveDaytimeAnnualLiters: number;
  oracleCapturePct: number;
  fixedTimerOracleCapturePct: number;
  gainVsFixedTimerPct: number;
  gainVsNaiveEqualEnergyPct: number;
}

export interface OffGridAnnual8760Stats {
  fleetCapexAed: number;
  batteryFleetUnits: number;
  batteryFleetPvKwp: number;
  batteryFleetStorageKwh: number;
  pvOnlyUnits: number;
  pvOnlyKwp: number;
  nadaBatteryForecastLiters: number;
  batteryFixedTimerLiters: number;
  equalCapexMultiUnitPvOnlyLiters: number;
  batteryVsMultiUnitPvPct: number;
  forecastVsTimerOnBatteryPct: number;
  annualOffGridLcowAedPerL: number;
  winterLcowAedPerL: number;
  summerLcowAedPerL: number;
  annualGridLcowAedPerL: number;
  winterAvgDailyLiters: number;
  summerAvgDailyLiters: number;
}

export interface SiteDustStats {
  daysCovered: number;
  hoursAbove100: number;
  hoursAbove150: number;
  waterForfeitedLitersAt100: number;
  waterForfeitedPctAt100: number;
  waterForfeitedLitersAt150: number;
  waterForfeitedPctAt150: number;
}

export interface ArchivedForecastBacktest {
  siteId: string;
  siteName: string;
  leadTimeLabel: string;
  period: string;
  daysEvaluated: number;
  budgetKwhPerDay: number;
  maeTempC: number | null;
  maeRhPct: number | null;
  oracleLiters: number;
  realForecastLiters: number;
  fixedTimerLiters: number;
  naiveDaytimeLiters: number;
  realForecastCapturePct: number;
  fixedTimerCapturePct: number;
  gainVsFixedTimerPct: number;
  gainVsNaiveDaytimePct: number;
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
  offGridAnnual8760?: OffGridAnnual8760Stats;
  dustStats?: SiteDustStats | null;
  monthly: MonthlyAtlasStat[];
}

export interface AtlasDataset {
  generatedAt: string;
  year: number;
  referenceModel: string;
  backtestAssumptions: string;
  archivedForecastBacktest?: ArchivedForecastBacktest | null;
  dataSource: string;
  sites: AtlasSite[];
}
