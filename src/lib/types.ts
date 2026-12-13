export interface MonthlyAtlasStat {
  month: number;
  avgDailyLiters: number;
  avgLitersPerKwh: number;
  meanRhPct: number;
  meanTempC: number;
  peakNightRhPct: number;
  eligibleHoursPerDay: number;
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
  annualEligibleHoursPerDay: number;
  monthly: MonthlyAtlasStat[];
}

export interface AtlasDataset {
  generatedAt: string;
  year: number;
  referenceModel: string;
  dataSource: string;
  sites: AtlasSite[];
}
