export interface PublishedStdBenchmark {
  yieldLitersPerDay?: number;
  secKwhPerL: number;
  sourceLabel: string;
}

export interface AwgModelSpec {
  id: string;
  name: string;
  tierEn: string;
  tierAr: string;
  ratedLitersPerDay: number;
  minTempC: number;
  minRhPct: number;
  ratedSecKwhPerL: number; // 0.20 kWh/L = 5.0 L/kWh at 30°C, 80% RH
  recommendedDailyEnergyKwh: number;
  dimensionsCm: string;
  weightKg: number;
  publishedStd267C60Rh?: PublishedStdBenchmark;
  sourceNote: string;
}

export const MA_HAWA_MODELS: AwgModelSpec[] = [
  {
    id: "genny-30",
    name: "Ma Hawa GENNY",
    tierEn: "Home / Majlis / Small Farm",
    tierAr: "منزلي / مجلس / مزرعة صغيرة",
    ratedLitersPerDay: 30,
    minTempC: 20,
    minRhPct: 40,
    ratedSecKwhPerL: 0.2,
    recommendedDailyEnergyKwh: 3.5,
    dimensionsCm: "54 × 42 × 130 cm",
    weightKg: 80,
    publishedStd267C60Rh: {
      yieldLitersPerDay: 19.7,
      secKwhPerL: 0.4,
      sourceLabel: "mahawa.ae / watergen.com",
    },
    sourceNote: "Published Ma Hawa spec: up to 30 L/day, cutoff >=20°C & >=40% RH",
  },
  {
    id: "gen-m1",
    name: "Ma Hawa GEN-M1",
    tierEn: "Commercial / Farm / Mosque",
    tierAr: "تجاري / مزرعة / مسجد",
    ratedLitersPerDay: 220,
    minTempC: 15,
    minRhPct: 20,
    ratedSecKwhPerL: 0.2,
    recommendedDailyEnergyKwh: 20,
    dimensionsCm: "159 × 84 × 130 cm",
    weightKg: 350,
    publishedStd267C60Rh: {
      secKwhPerL: 0.35,
      sourceLabel: "watergen.com",
    },
    sourceNote: "Published Ma Hawa spec: up to 220 L/day, cutoff >=15°C & >=20% RH",
  },
  {
    id: "gen-m-pro",
    name: "Ma Hawa GEN-M PRO",
    tierEn: "School / Community Hub",
    tierAr: "مدرسة / مركز مجتمعي",
    ratedLitersPerDay: 900,
    minTempC: 15,
    minRhPct: 20,
    ratedSecKwhPerL: 0.2,
    recommendedDailyEnergyKwh: 85,
    dimensionsCm: "160 × 100 × 165 cm (est.)",
    weightKg: 780,
    publishedStd267C60Rh: {
      secKwhPerL: 0.35,
      sourceLabel: "watergen.com GEN-M series",
    },
    sourceNote: "Published Ma Hawa spec: up to 900 L/day, cutoff >=15°C & >=20% RH",
  },
  {
    id: "gen-l",
    name: "Ma Hawa GEN-L",
    tierEn: "District / Industrial Plant",
    tierAr: "منطقة / محطة مجتمعية كبرى",
    ratedLitersPerDay: 6000,
    minTempC: 15,
    minRhPct: 20,
    ratedSecKwhPerL: 0.2,
    recommendedDailyEnergyKwh: 540,
    dimensionsCm: "285 × 223 × 264 cm",
    weightKg: 2630,
    publishedStd267C60Rh: {
      yieldLitersPerDay: 3600,
      secKwhPerL: 0.35,
      sourceLabel: "watergen.com",
    },
    sourceNote: "Published Ma Hawa spec: up to 6,000 L/day, 3,600 L/d std (26.7°C, 60% RH)",
  },
];

export function getAwgModel(id: string): AwgModelSpec {
  return MA_HAWA_MODELS.find((m) => m.id === id) ?? MA_HAWA_MODELS[1];
}
