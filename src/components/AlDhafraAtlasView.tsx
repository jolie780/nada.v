"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BatteryCharging,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Droplets,
  Layers,
  MapPin,
  Sun,
} from "lucide-react";
import { MA_HAWA_MODELS, getAwgModel } from "@/lib/awgModels";
import { WATER_BENCHMARKS_AED_PER_L } from "@/lib/economics";
import { recommendOffGridSystem } from "@/lib/solarSizing";
import type { AtlasDataset, AtlasSite } from "@/lib/types";
import InfoTip from "./InfoTip";

interface AlDhafraAtlasViewProps {
  atlas: AtlasDataset;
  selectedSiteId: string;
  onSyncSelection?: (site: AtlasSite, modelId: string, solarKwp: number, batteryKwh: number) => void;
  onLoadSiteInForecast: (site: AtlasSite, modelId: string, solarKwp: number, batteryKwh: number) => void;
  lang: "en" | "ar";
}

const MONTH_NAMES_EN = [
  "Annual Avg",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_NAMES_AR = [
  "المتوسط السنوي",
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

const MIN_LON = 51.55;
const MAX_LON = 54.55;
const MIN_LAT = 22.72;
const MAX_LAT = 24.65;

function project(lat: number, lon: number) {
  const x = ((lon - MIN_LON) / (MAX_LON - MIN_LON)) * 780;
  const y = (1 - (lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * 355;
  return { x, y };
}

function yieldColor(litersPerDay: number): string {
  if (litersPerDay >= 140) return "#0F766E";
  if (litersPerDay >= 100) return "#0284C7";
  if (litersPerDay >= 65) return "#D97706";
  return "#6B7280";
}

function zoneBadgeStyle(zone: string): string {
  if (zone === "Island" || zone === "Coastal") {
    return "bg-sky-50 text-sky-900 border-sky-200";
  }
  if (zone === "Inland") {
    return "bg-amber-50 text-amber-900 border-amber-200";
  }
  return "bg-stone-100 text-stone-800 border-stone-200";
}

interface LabelPlacement {
  dxSign: -1 | 0 | 1;
  dy: number;
  anchor: "start" | "end" | "middle";
}

const LABEL_LAYOUT: Record<string, LabelPlacement> = {
  "al-sila": { dxSign: 1, dy: 3.5, anchor: "start" },
  dalma: { dxSign: 1, dy: 3.5, anchor: "start" },
  barakah: { dxSign: -1, dy: 4, anchor: "end" },
  "al-humrah": { dxSign: -1, dy: -5, anchor: "end" },
  shuweihat: { dxSign: 0, dy: -12, anchor: "middle" },
  "bida-al-mutawaa": { dxSign: 0, dy: 16, anchor: "middle" },
  ruwais: { dxSign: 1, dy: 3.5, anchor: "start" },
  ghayathi: { dxSign: 1, dy: 4, anchor: "start" },
  "bu-hasa": { dxSign: -1, dy: 3.5, anchor: "end" },
  "al-mirfa": { dxSign: 0, dy: -13, anchor: "middle" },
  habshan: { dxSign: -1, dy: 3.5, anchor: "end" },
  "madinat-zayed": { dxSign: 1, dy: 3.5, anchor: "start" },
  tarif: { dxSign: 1, dy: 3.5, anchor: "start" },
  "liwa-west": { dxSign: -1, dy: -4, anchor: "end" },
  arada: { dxSign: -1, dy: 5, anchor: "end" },
  mezairaa: { dxSign: 0, dy: -13, anchor: "middle" },
  "tal-moreeb": { dxSign: 1, dy: 3.5, anchor: "start" },
  shah: { dxSign: 1, dy: 6, anchor: "start" },
  hameem: { dxSign: -1, dy: 1, anchor: "end" },
  "qasr-al-sarab": { dxSign: -1, dy: 11, anchor: "end" },
};

function toPerUnitSizing(unitsNeeded: number, totalPvKwp: number, totalBatKwh: number) {
  const units = Math.max(1, unitsNeeded);
  return {
    pvKwp: Math.max(1, Math.round((totalPvKwp / units) * 10) / 10),
    batteryKwh: Math.max(2, Math.round(totalBatKwh / units)),
  };
}

type ZoneFilter = "all" | "coastal" | "inland" | "desert";

export default function AlDhafraAtlasView({
  atlas,
  selectedSiteId,
  onSyncSelection,
  onLoadSiteInForecast,
  lang,
}: AlDhafraAtlasViewProps) {
  const [monthIdx, setMonthIdx] = useState<number>(0);
  const [inspectedId, setInspectedId] = useState<string>(selectedSiteId);
  const [hoveredSiteId, setHoveredSiteId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>("all");
  const [targetLitersDay, setTargetLitersDay] = useState<number>(150);
  const [plannerModelId, setPlannerModelId] = useState<string>("gen-m1");
  const [secStressKwhPerL, setSecStressKwhPerL] = useState<0.2 | 0.3 | 0.4>(0.2);
  const [showPlainGuide, setShowPlainGuide] = useState<boolean>(false);
  const [engineeringMode, setEngineeringMode] = useState<boolean>(false);

  useEffect(() => {
    if (atlas.sites.some((s) => s.id === selectedSiteId)) {
      setInspectedId(selectedSiteId);
    }
  }, [selectedSiteId, atlas.sites]);

  const isAr = lang === "ar";
  const plannerModel = useMemo(() => getAwgModel(plannerModelId), [plannerModelId]);

  const inspectedSite = useMemo(
    () => atlas.sites.find((s) => s.id === inspectedId) ?? atlas.sites[0],
    [atlas.sites, inspectedId]
  );

  const hoveredSite = useMemo(
    () => (hoveredSiteId ? atlas.sites.find((s) => s.id === hoveredSiteId) ?? null : null),
    [atlas.sites, hoveredSiteId]
  );

  const fleetPlan = useMemo(
    () => recommendOffGridSystem(targetLitersDay, inspectedSite, plannerModel, secStressKwhPerL),
    [targetLitersDay, inspectedSite, plannerModel, secStressKwhPerL]
  );

  const syncSelection = (
    nextSite: AtlasSite,
    nextModelId: string,
    nextTargetLitersDay: number,
    nextSecStress: 0.2 | 0.3 | 0.4
  ) => {
    if (!onSyncSelection) return;
    const nextModel = getAwgModel(nextModelId);
    const plan = recommendOffGridSystem(nextTargetLitersDay, nextSite, nextModel, nextSecStress);
    const single = toPerUnitSizing(plan.unitsNeeded, plan.recommendedPvKwp, plan.recommendedBatteryKwh);
    onSyncSelection(nextSite, nextModelId, single.pvKwp, single.batteryKwh);
  };

  const selectAtlasSite = (siteId: string) => {
    setInspectedId(siteId);
    const nextSite = atlas.sites.find((s) => s.id === siteId);
    if (nextSite) {
      syncSelection(nextSite, plannerModelId, targetLitersDay, secStressKwhPerL);
    }
  };

  const totalCapexSafe = Math.max(1, fleetPlan.estimatedCapexAed);
  const awgCapexPct = Math.round((fleetPlan.awgCapexAed / totalCapexSafe) * 100);
  const pvCapexPct = Math.round((fleetPlan.pvCapexAed / totalCapexSafe) * 100);
  const batCapexPct = Math.max(0, 100 - awgCapexPct - pvCapexPct);

  const getSiteVerdict = (offGridLcow: number) => {
    if (offGridLcow <= 0.65) {
      return {
        tone: "bg-teal-50 text-[#0F766E] border-teal-200",
        en: "Best Off-Grid Fit (Humid Coastal)",
        ar: "أفضل ملاءمة مستقلة (ساحلي رطب)",
      };
    }
    if (offGridLcow <= 0.95) {
      return {
        tone: "bg-amber-50 text-amber-900 border-amber-200",
        en: "Off-Grid Niche Only (Needs Battery Night-Shift)",
        ar: "مناسب للمواقع النائية فقط (يحتاج بطارية ليلية)",
      };
    }
    return {
      tone: "bg-stone-100 text-stone-800 border-stone-300",
      en: "High Cost — Only Where Zero Delivery Reaches",
      ar: "تكلفة مرتفعة — فقط عند انعدام التوصيل",
    };
  };
  const inspectedVerdict = getSiteVerdict(fleetPlan.estimatedOffGridLcowAedPerL);

  const executiveSummary = useMemo(() => {
    const genM1 = getAwgModel("gen-m1");
    const sortedAnnual = [...atlas.sites].sort(
      (a, b) => b.annualAvgDailyLiters - a.annualAvgDailyLiters
    );
    const best = sortedAnnual[0];
    const lowest = sortedAnnual[sortedAnnual.length - 1];
    const ratio = (best.annualAvgDailyLiters / Math.max(1, lowest.annualAvgDailyLiters)).toFixed(1);
    const lcows = atlas.sites.map(
      (s) =>
        s.offGridAnnual8760?.annualOffGridLcowAedPerL ??
        recommendOffGridSystem(s.annualAvgDailyLiters, s, genM1).estimatedOffGridLcowAedPerL
    );
    const gridLcows = atlas.sites
      .map((s) => s.offGridAnnual8760?.annualGridLcowAedPerL)
      .filter((v): v is number => typeof v === "number" && v > 0);
    return {
      best,
      lowest,
      ratio,
      minLcow: Math.min(...lcows).toFixed(2),
      maxLcow: Math.max(...lcows).toFixed(2),
      minGridLcow: (gridLcows.length ? Math.min(...gridLcows) : 0.205).toFixed(2),
      maxGridLcow: (gridLcows.length ? Math.max(...gridLcows) : 0.562).toFixed(2),
    };
  }, [atlas.sites]);

  const getSiteMetric = (site: AtlasSite) => {
    const scale = plannerModel.ratedLitersPerDay / 220.0;
    if (monthIdx === 0) {
      return {
        dailyLiters: Math.round(site.annualAvgDailyLiters * scale * 10) / 10,
        eff: site.annualAvgLitersPerKwh,
        rh: site.annualMeanRhPct,
        eligHrs: site.annualEligibleHoursPerDay,
      };
    }
    const m = site.monthly[monthIdx - 1];
    return {
      dailyLiters: Math.round(m.avgDailyLiters * scale * 10) / 10,
      eff: m.avgLitersPerKwh,
      rh: m.meanRhPct,
      eligHrs: m.eligibleHoursPerDay,
    };
  };

  const sortedSites = useMemo(() => {
    const filtered = atlas.sites.filter((s) => {
      if (zoneFilter === "all") return true;
      if (zoneFilter === "coastal") return s.zone === "Coastal" || s.zone === "Island";
      if (zoneFilter === "inland") return s.zone === "Inland";
      return s.zone === "Oasis" || s.zone === "Deep Desert";
    });
    return [...filtered].sort(
      (a, b) => getSiteMetric(b).dailyLiters - getSiteMetric(a).dailyLiters
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas.sites, monthIdx, plannerModelId, zoneFilter]);

  const maxMetricDailyLiters = Math.max(
    1,
    ...atlas.sites.map((s) => getSiteMetric(s).dailyLiters)
  );

  const maxInspectedMonthL = Math.max(
    180,
    ...inspectedSite.monthly.map((m) => m.avgDailyLiters)
  );

  const quickPresets = ["dalma", "al-mirfa", "madinat-zayed", "mezairaa", "qasr-al-sarab"]
    .map((id) => atlas.sites.find((s) => s.id === id))
    .filter((s): s is AtlasSite => Boolean(s));

  const dalmaSite = atlas.sites.find((s) => s.id === "dalma");
  const mezairaaSite = atlas.sites.find((s) => s.id === "mezairaa");
  const dalmaPvBeatsBatPct = dalmaSite?.offGridAnnual8760
    ? Math.round(
        ((dalmaSite.offGridAnnual8760.equalCapexMultiUnitPvOnlyLiters -
          dalmaSite.offGridAnnual8760.batteryFixedTimerLiters) /
          Math.max(1, dalmaSite.offGridAnnual8760.batteryFixedTimerLiters)) *
          1000
      ) / 10
    : 17.9;

  const annualTargetLiters = targetLitersDay * 365;
  const annualBottles500ml = annualTargetLiters * 2;
  const annualPlasticKg = Math.round(annualBottles500ml * 0.012);

  // Visual LCOW Horizontal Track positions (0.00 -> 2.00 AED/L)
  const clampPct = (val: number) => Math.max(1, Math.min(98, (val / 2.0) * 100));
  const offGridPinPct = clampPct(fleetPlan.estimatedOffGridLcowAedPerL);
  const gridPinPct = clampPct(fleetPlan.estimatedGridLcowAedPerL);

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* ARCHITECTURAL EXECUTIVE INSIGHT BANNER */}
      <section className="relative rounded-2xl bg-[#0C2D2B] text-white border border-[#164945] px-5 py-5 sm:px-7 sm:py-6 shadow-sm">
        {/* Subtle topographic contour lines clipped safely inside inner layer */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
          <svg
            viewBox="0 0 900 180"
            preserveAspectRatio="none"
            className="w-full h-full opacity-[0.09]"
          >
            <path d="M-20,140 Q180,85 380,125 T780,95 T940,120" fill="none" stroke="#D4B483" strokeWidth="1.5" />
            <path d="M-20,110 Q210,55 420,95 T810,60 T940,85" fill="none" stroke="#D4B483" strokeWidth="1.2" />
            <path d="M-20,168 Q160,120 350,152 T760,130 T940,150" fill="none" stroke="#5EEAD4" strokeWidth="1.2" />
          </svg>
        </div>

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#D4B483]">
              <Droplets className="w-3.5 h-3.5" />
              {isAr
                ? "خارطة نشر ماء الهوا في الظفرة — حماية المياه وتقليل البلاستيك الصحراوي"
                : "Al Dhafra Atmospheric Water Blueprint — Protecting Water & Cutting Desert Plastic"}
            </div>
            <h2 className="text-base sm:text-lg font-bold leading-snug text-white">
              {isAr
                ? "تحديد مواقع نجاح أجهزة ماء الهوا في الظفرة — سواء على شبكة الكهرباء أو بالطاقة الشمسية المستقلة."
                : "Pinpointing where atmospheric water generators win across Al Dhafra — on grid power or off-grid solar."}
            </h2>
            <p className="text-[11.5px] sm:text-xs text-teal-100/90 leading-relaxed">
              {isAr
                ? `مساران ناجحان: على الشبكة (${executiveSummary.minGridLcow}–${executiveSummary.maxGridLcow} درهم/لتر) تنافس توصيل ٥ جالون دون مخلفات محاليل مالحة (RO)، وبالطاقة الشمسية (${executiveSummary.minLcow}–${executiveSummary.maxLcow} درهم/لتر) تستبدل العبوات الصغيرة (١–٢ درهم) في الجزر ومخيمات ليوا. (اختبرنا التنبؤ قبل ٢٤ ساعة فوجدناه يضيف +٢.٤٪ فقط عن المؤقت الليلي — فالقيمة الكبرى في اختيار الموقع والتحجيم).`
                : `Two winning pathways: Grid AWGs (AED ${executiveSummary.minGridLcow}–${executiveSummary.maxGridLcow}/L) beat or match 5-gal delivery trucks across towns with zero RO brine; Off-grid solar AWGs (AED ${executiveSummary.minLcow}–${executiveSummary.maxLcow}/L) replace AED 1–2/L plastic bottles at remote islands, Liwa camps & field outposts. (24h weather forecasting adds just +2.4% over a 00–06 timer — siting & sizing drive impact.)`}
            </p>
            {/* 1-click climate contrast presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-teal-200/80 me-1">
                {isAr ? "مقارنة سريعة:" : "Compare microclimates:"}
              </span>
              {quickPresets.map((preset) => {
                const active = preset.id === inspectedSite.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => selectAtlasSite(preset.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                      active
                        ? "bg-[#D4B483] text-[#0C2D2B] font-semibold"
                        : "bg-white/10 text-teal-50 hover:bg-white/20"
                    }`}
                  >
                    {isAr ? preset.nameAr.split("(")[0].trim() : preset.nameEn.split("(")[0].trim()} (
                    {preset.annualAvgDailyLiters} L/d)
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 w-full lg:w-auto shrink-0 tabular-nums">
            <div className="rounded-xl bg-white/10 border border-white/10 px-3.5 py-2.5 flex sm:block items-center justify-between gap-2">
              <div>
                <span className="text-[10.5px] uppercase tracking-wide text-teal-200/80 block">
                  {isAr ? "تفاوت إنتاج المواقع" : "Site Yield Gap"}
                </span>
                <span className="sm:hidden text-[10.5px] text-teal-100/80 block">
                  {executiveSummary.best.annualAvgDailyLiters} vs {executiveSummary.lowest.annualAvgDailyLiters} L/d
                </span>
              </div>
              <div className="text-end sm:text-start">
                <span className="text-lg sm:text-xl font-bold font-mono text-white block">
                  {executiveSummary.ratio}×
                </span>
                <span className="hidden sm:block text-[10.5px] text-teal-100/80">
                  {executiveSummary.best.annualAvgDailyLiters} vs {executiveSummary.lowest.annualAvgDailyLiters} L/d
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/10 px-3.5 py-2.5 flex sm:block items-center justify-between gap-2">
              <div>
                <span className="text-[10.5px] uppercase tracking-wide text-teal-200/80 flex items-center gap-1">
                  {isAr ? "تكلفة الماء شمسياً" : "Solar Water Cost"}
                  <InfoTip
                    dark
                    align="end"
                    label="What is LCOW?"
                    text={
                      isAr
                        ? "LCOW = التكلفة الشاملة لإنتاج لتر واحد من الماء بالدرهم (تشمل ثمن الجهاز والألواح والبطارية والصيانة السنوية موزعة على ٧–١٠ سنوات)."
                        : "LCOW = Levelized Cost of Water: all-in cost per liter (AED/L) spreading AWG, solar PV, battery, and 4%/yr O&M over 7–10 years."
                    }
                  />
                </span>
                <span className="sm:hidden text-[10px] text-teal-100/80 block">
                  {isAr
                    ? `درهم/لتر (${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)} للـ٥ جالون)`
                    : `AED/L (${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)} 5-gal)`}
                </span>
              </div>
              <div className="text-end sm:text-start">
                <span className="text-lg sm:text-xl font-bold font-mono text-[#D4B483] block">
                  {executiveSummary.minLcow}–{executiveSummary.maxLcow}
                </span>
                <span className="hidden sm:block text-[10.5px] text-teal-100/80">
                  {isAr
                    ? `درهم/لتر (مقابل ${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)} للـ٥ جالون / ١–٢ للعبوات)`
                    : `AED/L (8,760h LCOW • vs ${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–${WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)} 5-gal)`}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/10 px-3.5 py-2.5 flex sm:block items-center justify-between gap-2">
              <div>
                <span className="text-[10.5px] uppercase tracking-wide text-teal-200/80 flex items-center gap-1">
                  {isAr ? "بيانات مناخ ٢٠٢٥" : "Real 2025 Weather"}
                  <InfoTip
                    dark
                    align="end"
                    label="What is ERA5?"
                    text={
                      isAr
                        ? "ERA5 = أرشيف إعادة التحليل المناخي الساعي الحقيقي لعام ٢٠٢٥ (٨,٧٦٠ ساعة × ٢٠ موقعاً حقيقياً في الظفرة)."
                        : "ERA5 = European Copernicus hourly historical climate reanalysis covering all 8,760 hours of 2025 across 20 real Al Dhafra coordinates."
                    }
                  />
                </span>
                <span className="sm:hidden text-[10.5px] text-teal-100/80 block">20 Al Dhafra sites (ERA5)</span>
              </div>
              <div className="text-end sm:text-start">
                <span className="text-lg sm:text-xl font-bold font-mono text-white block">175,200h</span>
                <span className="hidden sm:block text-[10.5px] text-teal-100/80">20 Al Dhafra sites (ERA5)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PLAIN-ENGLISH BEGINNER GUIDE, WATER SAFETY & UAE 40-50C FIELD REALITIES */}
      <div className="nada-card rounded-2xl px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => setShowPlainGuide((v) => !v)}
          className="w-full flex items-center justify-between gap-3 text-start"
        >
          <span className="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-[#111827]">
            <BookOpen className="w-4 h-4 text-[#0F766E] shrink-0" />
            {isAr
              ? "جديد على أجهزة ماء الهوا؟ دليل مبسط: شرح المصطلحات، سلامة مياه الشرب، وحرارة الصيف ٤٠–٥٠°م"
              : "New to AWGs? Plain-English Guide: Terms, Desert Water Safety & UAE 40–50°C Field Realities"}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full shrink-0">
            {showPlainGuide
              ? isAr
                ? "إخفاء"
                : "Hide"
              : isAr
              ? "اقرأ الشرح"
              : "Explain Terms"}
            {showPlainGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>

        {showPlainGuide && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-3 pt-3 border-t border-[#EFECE6] text-xs leading-relaxed text-gray-700">
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3 space-y-1.5">
              <div className="font-bold text-[#111827]">
                {isAr ? "١. المصطلحات ببساطة" : "1. Key Terms in Plain English"}
              </div>
              <ul className="space-y-1 text-[11.5px]">
                <li>
                  <strong>AWG:</strong>{" "}
                  {isAr
                    ? "جهاز يبرد الهواء الرطب ليكثف منه مياه شرب نقية (Atmospheric Water Generator)."
                    : "Atmospheric Water Generator — pulls drinking water from humid air using a cooling coil."}
                </li>
                <li>
                  <strong>LCOW (AED/L):</strong>{" "}
                  {isAr
                    ? "التكلفة الفعلية لكل لتر بالدرهم شاملة الجهاز والشمس والبطارية."
                    : "Levelized Cost of Water — all-in cost per liter in AED over the system's 7–10 yr life."}
                </li>
                <li>
                  <strong>ERA5 &amp; kWp / kWh:</strong>{" "}
                  {isAr
                    ? "ERA5 بيانات مناخ عام ٢٠٢٥؛ kWp حجم الألواح الشمسية؛ kWh سعة تخزين البطارية."
                    : "ERA5 is 2025 hourly weather data; kWp is solar panel capacity; kWh is battery storage."}
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3 space-y-1.5">
              <div className="font-bold text-[#0F766E]">
                {isAr ? "٢. هل ماء الهواء الصحراوي آمن للشرب؟" : "2. Is Desert-Air Water Safe to Drink?"}
              </div>
              <p className="text-[11.5px]">
                {isAr
                  ? "نعم مع الصيانة الدورية: تمرر وحدات ماء الهوا/واترجن الهواء عبر مرشح غبار دون ميكروني (<2.5 µm)، ثم تعالج الماء بترشيح متعدد المراحل (0.2 µm وكربون نشط)، وتعقيم بأشعة UV-C، وتوازن المعادن (Ca/Mg) لتطابق معايير WHO والإمارات. يجب استبدال الفلاتر ومصباح UV بانتظام وفحص الماء مخبرياً."
                  : "Yes when maintained: Ma Hawa / Watergen units pass intake air through a <2.5 µm sub-micron dust barrier, then multi-stage water filtration (down to 0.2 µm + activated carbon), germicidal UV-C, and Ca/Mg mineral balancing for WHO/UAE drinking standards. Scheduled filter/UV swaps and lab testing remain essential."}
              </p>
            </div>

            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3 space-y-1.5">
              <div className="font-bold text-[#B45309]">
                {isAr ? "٣. حرارة ٤٠–٥٠°م والغبار والصيانة" : "3. UAE 40–50°C Heat, Dust & Care"}
              </div>
              <p className="text-[11.5px]">
                {isAr
                  ? "حرارة الصيف المرتفعة تقلل كفاءة التبريد وترفع استهلاك الكهرباء (اختبر ذلك أدناه عبر زر 0.30 أو 0.40 kWh/L). يفترض التحجيم معامل أداء شمسياً PR=0.78 (مع ضرورة غسل الألواح من الغبار)، بينما تستثني تكلفة اللتر الأساسية تبديل الفلاتر وعمالة الصيانة الميدانية."
                  : "40–50°C ambient heat reduces chiller efficiency and raises electricity use (stress-test 0.30 or 0.40 kWh/L right below). Solar sizing uses desert PR = 0.78 assuming regular panel washing to avoid 15–30% dust soiling losses; baseline AED/L excludes filter swaps & field labor."}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* SIGNATURE COMPARISON: DALMA ISLAND VS MEZAIRA'A (LIWA FINALS VENUE) */}
      {dalmaSite && mezairaaSite && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          <button
            type="button"
            onClick={() => selectAtlasSite(dalmaSite.id)}
            className={`text-start nada-card rounded-2xl p-4 transition border-s-4 ${
              inspectedSite.id === dalmaSite.id
                ? "border-s-[#0F766E] ring-1 ring-[#0F766E]/30 bg-teal-50/35"
                : "border-s-[#0F766E]/50 hover:bg-[#FAF9F6]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">
                {isAr ? "جزيرة دلما (ساحل الخليج)" : "Dalma Island (Humid Gulf Island)"}
              </span>
              <span className="font-mono text-[11px] font-bold text-[#0F766E] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                {dalmaSite.annualAvgDailyLiters} L/d • Solar AED{" "}
                {dalmaSite.offGridAnnual8760?.annualOffGridLcowAedPerL.toFixed(2)}/L
              </span>
            </div>
            <p className="text-[11.5px] text-gray-600 mt-1.5 leading-relaxed">
              {isAr ? (
                <>
                  <strong>كهرباء الشبكة: AED {dalmaSite.offGridAnnual8760?.annualGridLcowAedPerL.toFixed(2)}/لتر</strong>{" "}
                  (أرخص من عبوات ٥ جالون!). رطوبة النهار ٦٧٪، لذا{" "}
                  <strong>٤ وحدات شمسية نهارية بلا بطاريات تتفوق بـ+{dalmaPvBeatsBatPct}٪</strong>{" "}
                  (البطارية تتراجع {dalmaSite.offGridAnnual8760?.batteryVsMultiUnitPvPct}٪) بنفس الميزانية.
                </>
              ) : (
                <>
                  <strong>Grid AWG: AED {dalmaSite.offGridAnnual8760?.annualGridLcowAedPerL.toFixed(2)}/L</strong>{" "}
                  (cheaper than 5-gal delivery!). Daytime RH stays ~{dalmaSite.daytimeMeanRhPct}%, so{" "}
                  <strong>4× PV-Only beats batteries by +{dalmaPvBeatsBatPct}%</strong>{" "}
                  (batteries trail {dalmaSite.offGridAnnual8760?.batteryVsMultiUnitPvPct}%) at equal CAPEX.
                </>
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => selectAtlasSite(mezairaaSite.id)}
            className={`text-start nada-card rounded-2xl p-4 transition border-s-4 ${
              inspectedSite.id === mezairaaSite.id
                ? "border-s-[#D97706] ring-1 ring-amber-400/50 bg-amber-50/35"
                : "border-s-[#D97706]/50 hover:bg-[#FAF9F6]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">
                {isAr ? "مزيرعة، ليوا (مقر النهائيات — داخلي)" : "Mezaira'a, Liwa (Inland Oasis — Finals Venue)"}
              </span>
              <span className="font-mono text-[11px] font-bold text-[#B45309] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                {mezairaaSite.annualAvgDailyLiters} L/d • Solar AED{" "}
                {mezairaaSite.offGridAnnual8760?.annualOffGridLcowAedPerL.toFixed(2)}/L
              </span>
            </div>
            <p className="text-[11.5px] text-gray-600 mt-1.5 leading-relaxed">
              {isAr ? (
                <>
                  <strong>كهرباء الشبكة: AED {mezairaaSite.offGridAnnual8760?.annualGridLcowAedPerL.toFixed(2)}/لتر</strong>{" "}
                  (ضمن نطاق ٥ جالون). جفاف النهار (٢٦٪) مقابل الليل (٥٥٪) يجعل <strong>البطارية + مؤقت ٠٠–٠٦ تضاعف الإنتاج (+١٠٤.٣٪)</strong>؛ والطاقة الشمسية للمخيمات خارج التوصيل فقط.
                </>
              ) : (
                <>
                  <strong>Grid AWG: AED {mezairaaSite.offGridAnnual8760?.annualGridLcowAedPerL.toFixed(2)}/L</strong>{" "}
                  (matches 5-gal). Dry days ({mezairaaSite.daytimeMeanRhPct}%) vs humid nights ({mezairaaSite.nighttimeMeanRhPct}%) mean{" "}
                  <strong>Batteries + 00–06 Timer double output (+104.3%)</strong>; solar only beats AED 1–2 retail bottles.
                </>
              )}
            </p>
          </button>
        </div>
      )}

      {/* EXECUTIVE FLEET & OFF-GRID SITING PLANNER */}
      <div className="nada-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
              {isAr
                ? "مخطط الأسطول والتكلفة الإقليمي"
                : "Site Water Planner & Cost Estimator"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-[#111827]">
                {isAr
                  ? `تخصيص النظام لموقع: ${inspectedSite.nameAr}`
                  : `Recommendation — ${inspectedSite.nameEn}`}
              </h3>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${inspectedVerdict.tone}`}
              >
                {isAr ? inspectedVerdict.ar : inspectedVerdict.en}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {engineeringMode
                ? atlas.dataSource
                : isAr
                ? "اختر احتياجك اليومي من الماء أو انقر على أي منطقة على الخريطة لمعرفة الحجم والتكلفة."
                : "Pick daily drinking water demand or click any town on the map for plain sizing & cost."}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center bg-[#F4F2EC] border border-[#E5E3DC] rounded-xl p-1 shrink-0 text-xs">
            <button
              type="button"
              onClick={() => setEngineeringMode(false)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition whitespace-nowrap ${
                !engineeringMode
                  ? "bg-white text-[#0C2D2B] shadow-sm"
                  : "text-gray-600 hover:text-[#111827]"
              }`}
            >
              {isAr ? "عرض مبسط" : "Simple View"}
            </button>
            <button
              type="button"
              onClick={() => setEngineeringMode(true)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition whitespace-nowrap ${
                engineeringMode
                  ? "bg-[#0C2D2B] text-white shadow-sm"
                  : "text-gray-600 hover:text-[#111827]"
              }`}
            >
              {isAr ? "هندسي ومعادلات" : "Engineering & Math"}
            </button>
          </div>
        </div>

        {!engineeringMode ? (
          <div className="space-y-4">
            {/* SINGLE PLAIN-ENGLISH DEMAND CONTROL BAR */}
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
                <span className="text-[#111827]">
                  {isAr
                    ? "كم لتراً من مياه الشرب تحتاج يومياً؟"
                    : "How much drinking water do you need per day?"}
                </span>
                <span className="font-mono text-[#0F766E] tabular-nums">
                  {targetLitersDay} L/d{" "}
                  <span className="font-sans text-xs font-normal text-gray-500">
                    ({isAr
                      ? `~${Math.max(5, Math.round(targetLitersDay / 3))} شخص/يوم`
                      : `~${Math.max(5, Math.round(targetLitersDay / 3))} people/day`})
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={3000}
                step={10}
                value={targetLitersDay}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setTargetLitersDay(val);
                  syncSelection(inspectedSite, plannerModelId, val, secStressKwhPerL);
                }}
                className="w-full nada-slider"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    [50, isAr ? "مخيم ٥٠ (~١٥ شخص)" : "50 L/d (~15 ppl)"],
                    [150, isAr ? "مزرعة ١٥٠ (~٥٠ شخص)" : "150 L/d (~50 ppl)"],
                    [400, isAr ? "نقطة ٤٠٠ (~١٣٠ شخص)" : "400 L/d (~130 ppl)"],
                    [1000, isAr ? "مركز ١٠٠٠ (~٣٣٠ شخص)" : "1,000 L/d (~330 ppl)"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setTargetLitersDay(val);
                      syncSelection(inspectedSite, plannerModelId, val, secStressKwhPerL);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                      targetLitersDay === val
                        ? "bg-[#0F766E] text-white"
                        : "bg-white border border-[#E5E3DC] text-gray-700 hover:bg-teal-50"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* 1-SENTENCE PLAIN-ENGLISH DECISION SUMMARY */}
            <div className="rounded-xl bg-teal-50/55 border border-teal-200 px-4 py-3 text-xs sm:text-[13px] text-[#0C2D2B] leading-relaxed">
              {isAr ? (
                <>
                  في موقع <strong>{inspectedSite.nameAr}</strong> لتوفير{" "}
                  <strong>{targetLitersDay} لتراً/يوم</strong>: تحتاج{" "}
                  <strong>
                    {fleetPlan.unitsNeeded}× {plannerModel.name.replace("Ma Hawa ", "")}
                  </strong>{" "}
                  ومساحة ألواح شمسية نحو <strong>{fleetPlan.pvAreaM2} م²</strong>
                  {inspectedSite.offGridAnnual8760 &&
                  inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct < 0
                    ? " (هذا الموقع الساحلي رطب نهاراً ويعمل بكفاءة على الشمس المباشرة أو الشبكة)."
                    : " مع بطارية ليلية لأن رطوبة الصحراء ترتفع ليلاً."}
                  {" "}التكلفة: <strong>AED {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/لتر</strong> شمسياً أو{" "}
                  <strong>AED {fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/لتر</strong> على الشبكة (مقابل 0.42–0.63
                  لعبوات ٥ جالون و1.00–2.00 للعبوات الصغيرة).
                </>
              ) : (
                <>
                  For <strong>{targetLitersDay} L/day</strong> at <strong>{inspectedSite.nameEn}</strong>: you need{" "}
                  <strong>
                    {fleetPlan.unitsNeeded}× {plannerModel.name.replace("Ma Hawa ", "")}
                  </strong>{" "}
                  water machine{fleetPlan.unitsNeeded > 1 ? "s" : ""} and ~<strong>{fleetPlan.pvAreaM2} m²</strong> of solar
                  panels
                  {inspectedSite.offGridAnnual8760 &&
                  inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct < 0
                    ? " (this humid coast works well directly on daytime sun or grid power)."
                    : " with night battery storage because desert air is moist overnight."}
                  {" "}Water cost: <strong>AED {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L</strong> off-grid solar or{" "}
                  <strong>AED {fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L</strong> on grid power (vs. AED 0.42–0.63/L
                  5-gallon trucks and AED 1.00–2.00/L small retail bottles).
                </>
              )}
            </div>

            {/* 3 CLEAN JARGON-FREE SUMMARY CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-[#111827] space-y-1">
                <span className="text-[11px] font-medium text-gray-500 block">
                  {isAr ? "١. ما تحتاجه من تجهيزات" : "1. What You Need"}
                </span>
                <span className="text-lg font-bold font-mono text-[#111827] block">
                  {fleetPlan.unitsNeeded}× {plannerModel.name.replace("Ma Hawa ", "")}
                </span>
                <span className="text-xs text-gray-600 block">
                  {isAr
                    ? `~${fleetPlan.pvAreaM2} م² ألواح شمسية ${
                        inspectedSite.offGridAnnual8760 &&
                        inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct < 0
                          ? "(الساحل مناسب للنهار/الشبكة)"
                          : "+ بطارية للتشغيل الليلي"
                      }`
                    : `~${fleetPlan.pvAreaM2} m² solar panels ${
                        inspectedSite.offGridAnnual8760 &&
                        inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct < 0
                          ? "(coast works on daytime sun/grid)"
                          : "+ night battery bank"
                      }`}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-[#0369A1] space-y-2">
                <div>
                  <span className="text-[11px] font-medium text-gray-500 block">
                    {isAr ? "٢. التكلفة التقديرية للتركيب" : "2. Estimated Setup Cost"}
                  </span>
                  <span className="text-lg font-bold font-mono text-[#111827] block">
                    AED {fleetPlan.estimatedCapexAed.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden flex bg-gray-200">
                  <div className="h-full bg-[#111827]" style={{ width: `${awgCapexPct}%` }} />
                  <div className="h-full bg-amber-500" style={{ width: `${pvCapexPct}%` }} />
                  <div className="h-full bg-[#0F766E]" style={{ width: `${batCapexPct}%` }} />
                </div>
                <span className="text-[10.5px] text-gray-600 block">
                  {isAr
                    ? `الأجهزة ${awgCapexPct}% • الشمس ${pvCapexPct}% • البطارية ${batCapexPct}%`
                    : `Machines ${awgCapexPct}% • Solar ${pvCapexPct}% • Battery ${batCapexPct}%`}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 border-t-2 border-t-[#0F766E] space-y-1">
                <span className="text-[11px] font-semibold text-teal-900 block">
                  {isAr ? "٣. تكلفة لتر الماء" : "3. Your Water Cost"}
                </span>
                <span className="text-xl font-bold font-mono text-[#0F766E] block">
                  AED {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L{" "}
                  <span className="font-sans text-xs font-medium text-teal-900">
                    {isAr ? "(شمسياً)" : "(off-grid solar)"}
                  </span>
                </span>
                <span className="text-xs text-teal-950 font-medium block">
                  {isAr
                    ? `على شبكة الكهرباء: AED ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/لتر`
                    : `On grid power: AED ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L`}
                </span>
                <span className="text-[10px] text-gray-600 block pt-0.5">
                  {isAr
                    ? "لا يشمل تبديل الفلاتر الدورية وفحص المختبر وغسيل الألواح."
                    : "Excludes periodic filter swaps, lab water tests & panel washing."}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setEngineeringMode(true)}
                className="text-xs font-semibold text-[#0F766E] hover:underline"
              >
                {isAr
                  ? "هل تريد اختيار الطراز ومعادلات الطاقة واختبار حر ٤٥°م؟ افتح العرض الهندسي ←"
                  : "Need machine selector, kWp/kWh sizing math & 45°C heat stress test? Switch to Engineering View →"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
              <div className="bg-[#FAF9F6] border border-[#EFECE6] rounded-xl px-3 py-2 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-gray-700">{isAr ? "الاحتياج اليومي" : "Target Demand"}</span>
                  <span className="font-mono text-[#0F766E]">{targetLitersDay} L/d</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={3000}
                  step={10}
                  value={targetLitersDay}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setTargetLitersDay(val);
                    syncSelection(inspectedSite, plannerModelId, val, secStressKwhPerL);
                  }}
                  className="w-full nada-slider"
                />
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      [50, isAr ? "مخيم ٥٠" : "50 Camp"],
                      [150, isAr ? "مزرعة ١٥٠" : "150 Farm"],
                      [400, isAr ? "نقطة ٤٠٠" : "400 Post"],
                      [1000, isAr ? "مركز ١٠٠٠" : "1k Hub"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setTargetLitersDay(val);
                        syncSelection(inspectedSite, plannerModelId, val, secStressKwhPerL);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition ${
                        targetLitersDay === val
                          ? "bg-[#0F766E] text-white"
                          : "bg-white border border-[#E5E3DC] text-gray-600 hover:bg-teal-50"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#FAF9F6] border border-[#EFECE6] rounded-xl px-3 py-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isAr ? "طراز ماء الهوا" : "Ma Hawa Model"}
                </label>
                <select
                  value={plannerModelId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPlannerModelId(nextId);
                    syncSelection(inspectedSite, nextId, targetLitersDay, secStressKwhPerL);
                  }}
                  className="w-full bg-white border border-[#E5E3DC] rounded-lg px-2 py-1 text-xs font-medium text-gray-900"
                >
                  {MA_HAWA_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.ratedLitersPerDay} L/d)
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-gray-500 block mt-1">
                  {isAr ? "اختبر ١ وحدة ← أسطول متعدد" : "Auto-scales units + solar + battery"}
                </span>
              </div>

              <div className="bg-[#FAF9F6] border border-[#EFECE6] rounded-xl px-3 py-2 space-y-1.5">
                <div className="flex justify-between items-center text-xs font-semibold">
                  <span className="text-gray-700 flex items-center gap-1">
                    {isAr ? "اختبار استهلاك الكهرباء" : "Power Draw Test"}
                    <InfoTip
                      align="end"
                      label="Electricity sensitivity explanation"
                      text={
                        isAr
                          ? "٠.٢٠ ك.و.س/لتر هي نقطة الكتالوج المثالية. في صيف الإمارات ٤٠–٥٠°م قد يرتفع الاستهلاك نحو ٠.٣٠–٠.٤٠ ك.و.س/لتر — اضغط لاختبار أثره على الألواح والتكلفة."
                          : "0.20 kWh/L is the catalog optimum. Real 40–50°C UAE heat & fan losses can push power draw to 0.30–0.40 kWh/L — click to test impact on PV size & LCOW."
                      }
                    />
                  </span>
                  <span className="font-mono text-[#B45309]">{secStressKwhPerL.toFixed(2)}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      [0.2, "0.20", isAr ? "كتالوج" : "Catalog"],
                      [0.3, "0.30", isAr ? "ميداني" : "Field"],
                      [0.4, "0.40", isAr ? "حر ٤٥°" : "45°C Hot"],
                    ] as const
                  ).map(([secVal, code, sub]) => (
                    <button
                      key={secVal}
                      type="button"
                      onClick={() => {
                        setSecStressKwhPerL(secVal);
                        syncSelection(inspectedSite, plannerModelId, targetLitersDay, secVal);
                      }}
                      className={`rounded-lg py-1 px-1 text-center border transition ${
                        secStressKwhPerL === secVal
                          ? "bg-[#0C2D2B] text-white border-[#0C2D2B]"
                          : "bg-white text-gray-700 border-[#E5E3DC] hover:bg-teal-50"
                      }`}
                    >
                      <span className="block font-mono text-[10.5px] font-bold leading-tight">{code}</span>
                      <span className="block text-[9px] opacity-80 leading-tight">{sub}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 5 KPI CARDS */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3 pt-1 tabular-nums">
              <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-[#111827]">
                <span className="text-[11px] font-medium text-gray-500 block">
                  {isAr ? "عدد الوحدات المطلوبة" : "Fleet Sizing"}
                </span>
                <span className="text-lg sm:text-xl font-bold font-mono text-[#111827] block mt-0.5">
                  {fleetPlan.unitsNeeded}× {plannerModel.name.replace("Ma Hawa ", "")}
                </span>
                <span className="text-[11px] text-gray-600 block">
                  ~{fleetPlan.expectedDailyLitersPerUnit} L/d {isAr ? "لكل وحدة" : "avg per unit"}
                </span>
                <span className="text-[10px] font-mono text-gray-500 block mt-0.5">
                  {plannerModel.dimensionsCm} • {plannerModel.weightKg.toLocaleString()} kg
                </span>
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-amber-500">
                <span className="text-[11px] font-medium text-gray-500 flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5 text-amber-600" />
                  {isAr ? "قدرة الألواح الشمسية" : "Solar PV Array"}
                </span>
                <span className="text-lg sm:text-xl font-bold font-mono text-[#111827] block mt-0.5">
                  {fleetPlan.recommendedPvKwp} kWp
                </span>
                <span className="text-[11px] text-gray-600 block">
                  ~{fleetPlan.pvAreaM2} m² • {inspectedSite.meanPeakSunHours}{" "}
                  {isAr ? "س ذروة/يوم" : "sun h/day"}
                </span>
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-[#0F766E]">
                <span className="text-[11px] font-medium text-gray-500 flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#0F766E]" />
                  {isAr ? "بطارية العمل الليلي" : "LiFePO₄ Storage"}
                </span>
                <span className="text-lg sm:text-xl font-bold font-mono text-[#0F766E] block mt-0.5">
                  {fleetPlan.recommendedBatteryKwh} kWh
                </span>
                <span className="text-[11px] text-gray-600 block">
                  {fleetPlan.nightSharePct}% {isAr ? "تشغيل ليلي" : "night shift"} ({inspectedSite.daytimeMeanRhPct}%→
                  {inspectedSite.nighttimeMeanRhPct}% RH)
                </span>
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] border-t-2 border-t-[#0369A1]">
                <span className="text-[11px] font-medium text-gray-500 block">
                  {isAr ? "التكلفة الرأسمالية التقديرية" : "Est. System CAPEX"}
                </span>
                <span className="text-lg sm:text-xl font-bold font-mono text-[#111827] block mt-0.5">
                  AED {fleetPlan.estimatedCapexAed.toLocaleString()}
                </span>
                <span
                  className="text-[11px] text-gray-600 block"
                  title={
                    fleetPlan.bottledWaterPaybackYears && fleetPlan.estimatedOffGridLcowAedPerL < 1.2
                      ? isAr
                        ? "استرداد بسيط مقابل العبوات الصغيرة فقط (١.٢٠ درهم/لتر، خصم 0٪)؛ لا يتفوق على عبوات ٥ جالون أينما وصل التوصيل."
                        : "Simple payback vs AED 1.20/L small retail bottles only (0% discount rate); does not beat delivered 5-gallon water where trucks reach."
                      : undefined
                  }
                >
                  {fleetPlan.bottledWaterPaybackYears && fleetPlan.estimatedOffGridLcowAedPerL < 1.2
                    ? isAr
                      ? `~${fleetPlan.bottledWaterPaybackYears} سنة مقابل العبوات الصغيرة (١.٢٠ د/ل)`
                      : `~${fleetPlan.bottledWaterPaybackYears} yr vs AED 1.20/L retail bottles`
                    : isAr
                    ? "تقدير تخطيطي إماراتي"
                    : "Indicative UAE estimate"}
                </span>
              </div>

              <div className="col-span-2 lg:col-span-1 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 border-t-2 border-t-[#0F766E]">
                <span className="text-[11px] font-semibold text-teal-900 flex items-center gap-1">
                  {isAr ? "تكلفة اللتر السنوية (شتاء / صيف)" : "Seasonal LCOW (Winter / Summer)"}
                  <InfoTip
                    align="end"
                    label="LCOW formula details"
                    text={
                      isAr
                        ? "التكلفة السنوية الإجمالية ÷ لترات السنة. تستثني فلاتر الصيانة وإغلاق العواصف الغبارية."
                        : "Total annualized equipment + O&M cost divided by annual liters. Excludes cartridge swaps, lab water tests, and dust pauses."
                    }
                  />
                </span>
                <span className="text-xl font-bold font-mono text-[#0F766E] block mt-0.5">
                  AED {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L
                </span>
                <span className="text-[11px] text-teal-900 block">
                  {isAr
                    ? `شتاء ${fleetPlan.winterLcowAedPerL.toFixed(2)} / صيف ${fleetPlan.summerLcowAedPerL.toFixed(2)} • شبكة ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}`
                    : `W: ${fleetPlan.winterLcowAedPerL.toFixed(2)} / S: ${fleetPlan.summerLcowAedPerL.toFixed(2)} • Grid ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}`}
                </span>
              </div>
            </div>

            {/* INLINE CAPEX & SIZING MATH BREAKDOWN (ANSWERS USER TESTER TRUST GAP) */}
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] px-4 py-3 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-gray-800">
                  {isAr
                    ? "مكونات التكلفة وكيفية حساب التحجيم:"
                    : "How This System & Cost Are Calculated:"}
                </span>
                <span className="font-mono text-gray-600 tabular-nums">
                  {isAr
                    ? `التكلفة السنوية: AED ${fleetPlan.annualizedCostAed.toLocaleString()}/سنة`
                    : `Annualized: AED ${fleetPlan.annualizedCostAed.toLocaleString()}/yr (${(targetLitersDay * 365).toLocaleString()} L/yr)`}
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-200">
                <div
                  className="h-full bg-[#111827] transition-all"
                  style={{ width: `${awgCapexPct}%` }}
                  title={`AWG Hardware: ${awgCapexPct}%`}
                />
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: `${pvCapexPct}%` }}
                  title={`Solar PV: ${pvCapexPct}%`}
                />
                <div
                  className="h-full bg-[#0F766E] transition-all"
                  style={{ width: `${batCapexPct}%` }}
                  title={`LiFePO4 Battery: ${batCapexPct}%`}
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 tabular-nums text-gray-700">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-3.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#111827] inline-block" />
                    {isAr ? "جهاز AWG:" : "AWG Unit:"}{" "}
                    <strong className="font-mono">AED {fleetPlan.awgCapexAed.toLocaleString()}</strong> ({awgCapexPct}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                    {isAr ? "ألواح شمسية:" : "Solar PV:"}{" "}
                    <strong className="font-mono">AED {fleetPlan.pvCapexAed.toLocaleString()}</strong> (~{fleetPlan.pvAreaM2}{" "}
                    m², {pvCapexPct}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#0F766E] inline-block" />
                    {isAr ? "بطارية LiFePO₄:" : "Battery:"}{" "}
                    <strong className="font-mono">AED {fleetPlan.batteryCapexAed.toLocaleString()}</strong> ({batCapexPct}%)
                  </span>
                </div>
                <span className="text-[10.5px] text-gray-500 font-mono">
                  PV PR=0.78 • DoD=85% • RTE=90% • {fleetPlan.totalDailyKwhNeeded} kWh/d
                </span>
              </div>

              <p className="text-[10.5px] text-gray-600 leading-relaxed pt-0.5 border-t border-[#EAE7DF]">
                {isAr
                  ? `معادلة التحجيم والافتراضات: الألواح = (${fleetPlan.totalDailyKwhNeeded} ك.و.س/يوم ÷ [${inspectedSite.meanPeakSunHours} س ذروة × 0.78 PR × 0.90 RTE])؛ البطارية = (${fleetPlan.nightSharePct}٪ حصة الليل ÷ [0.85 DoD × 0.90 RTE]). الاستهلاك: 10 سنوات للألواح والجهاز، 7 سنوات للبطارية، و4٪/سنة صيانة عامة — لا يشمل غسيل الألواح أو الفلاتر الدورية أو إغلاق العواصف الترابية.`
                  : `Sizing & Cost Basis: PV kWp = ${fleetPlan.totalDailyKwhNeeded} kWh/d ÷ (${inspectedSite.meanPeakSunHours} sun h × 0.78 PR × 0.90 RTE); Battery kWh = ${fleetPlan.nightSharePct}% night load ÷ (0.85 DoD × 0.90 RTE); ~5.5 m²/kWp array footprint. Straight-line 10yr AWG/PV, 7yr Battery, 0% discount, +4%/yr base O&M — excludes filter/UV swaps, lab tests, PV dust washing & storm lockouts.`}
              </p>
            </div>
          </div>
        )}

        {/* VISUAL HORIZONTAL LCOW BENCHMARK BAR (0 -> 2.00 AED/L) */}
        <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-gray-700">
              {isAr
                ? "موقع هذا النظام على مقياس تكلفة المياه في الإمارات (درهم / لتر)"
                : "UAE Water Cost Benchmarks (AED / Liter) — Where Off-Grid Solar AWGs Fit"}
            </span>
            <span className="text-gray-600">
              {isAr
                ? "الفئة المستهدفة: مخيمات ليوا/مرعب الموسمية، المزارع والنقاط البعيدة دون شبكة أو توصيل ٥ جالون، والجزر النائية (بديلاً للعبوات الصغيرة ١–٢ درهم)"
                : "Target customers: remote Liwa/Moreeb desert camps, off-grid farms and outposts, and island sites lacking grid/5-gal delivery (beats AED 1–2/L retail bottles)"}
            </span>
          </div>

          <div dir="ltr" className="relative h-7 my-3.5 rounded-lg bg-white border border-[#E5E3DC] overflow-visible">
            {/* Shaded cost zones */}
            <div
              className="absolute top-0 bottom-0 left-[1%] w-[2.5%] bg-sky-100 border-x border-sky-300"
              title="Farm Brackish RO (AED 0.02–0.05/L)"
            />
            <div
              className="absolute top-0 bottom-0 left-[2.5%] w-[3.5%] bg-amber-100/80 border-r border-amber-300"
              title="Trucked Water (AED 0.05–0.12/L)"
            />
            <div
              className="absolute top-0 bottom-0 left-[21%] w-[10.5%] bg-violet-100/80 border-x border-violet-300"
              title="Delivered 5-Gallon (18.9 L) Dispenser Water (AED 0.42–0.63/L)"
            />
            <div
              className="absolute top-0 bottom-0 left-[50%] right-0 bg-rose-50 border-l border-rose-200 rounded-r-lg"
              title="UAE Retail Bottled Water (AED 1.00–2.00/L)"
            />
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-rose-800">
              <span className="sm:hidden">Retail 1–2</span>
              <span className="hidden sm:inline">Retail Bottles (1.00–2.00)</span>
            </span>

            {/* Grid Pin */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#0369A1]"
              style={{ left: `${gridPinPct}%` }}
              title={`Grid-Connected AWG: AED ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L`}
            >
              <span
                className={`absolute -top-2.5 px-1.5 py-0.2 rounded bg-[#0369A1] text-white text-[9px] font-mono font-semibold whitespace-nowrap ${
                  gridPinPct < 14
                    ? "left-0 translate-x-0"
                    : gridPinPct > 86
                    ? "right-0 translate-x-0"
                    : "-translate-x-1/2"
                }`}
              >
                Grid {fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}
              </span>
            </div>

            {/* Off-Grid Solar Pin */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#0F766E]"
              style={{ left: `${offGridPinPct}%` }}
              title={`Off-Grid Solar AWG: AED ${fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L`}
            >
              <span
                className={`absolute -bottom-2.5 px-1.5 py-0.2 rounded bg-[#0C2D2B] text-white text-[9.5px] font-mono font-bold whitespace-nowrap shadow-sm ${
                  offGridPinPct < 14
                    ? "left-0 translate-x-0"
                    : offGridPinPct > 86
                    ? "right-0 translate-x-0"
                    : "-translate-x-1/2"
                }`}
              >
                Solar {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}
              </span>
            </div>
          </div>

          <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-gray-500 pt-1">
            <span>AED 0.00</span>
            <span className="inline-flex flex-wrap items-center gap-2.5 font-sans text-gray-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-sky-200 border border-sky-400 inline-block" />
                Farm RO 0.02–0.05
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-amber-200 border border-amber-400 inline-block" />
                Trucked 0.05–0.12
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-sm bg-violet-200 border border-violet-400 inline-block" />
                5-Gal Delivery 0.42–0.63
              </span>
            </span>
            <span>AED 1.00</span>
            <span>AED 2.00/L</span>
          </div>

          <div
            className={`text-[11px] rounded-lg border px-3 py-2 leading-relaxed ${
              fleetPlan.estimatedOffGridLcowAedPerL > WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax
                ? "bg-amber-50/80 border-amber-200 text-amber-950"
                : "bg-teal-50/60 border-teal-200 text-teal-950"
            }`}
          >
            {fleetPlan.estimatedOffGridLcowAedPerL > WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax ? (
              isAr ? (
                <>
                  <strong>تنبيه عبوات ٥ جالون:</strong> في هذا الموقع، الطاقة الشمسية المستقلة (
                  {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)} د/ل) أغلى من توصيل ٥ جالون (0.42–0.63 د/ل) وكهرباء
                  الشبكة ({fleetPlan.estimatedGridLcowAedPerL.toFixed(2)} د/ل) — مجدية فقط في المواقع النائية دون شبكة
                  أو توصيل بديلاً للعبوات الصغيرة (١–٢ د/ل).
                </>
              ) : (
                <>
                  <strong>5-Gallon Caveat:</strong> At this site, off-grid solar (AED{" "}
                  {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L) costs more than delivered 5-gallon water (AED{" "}
                  {WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–
                  {WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)}/L) and grid AWG (AED{" "}
                  {fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L). It is viable only where neither grid nor 5-gal
                  trucks reach, replacing AED 1.00–2.00/L retail small bottles.
                </>
              )
            ) : isAr ? (
              <>
                <strong>ملاحظة عبوات ٥ جالون:</strong> في هذا الموقع الساحلي الرطب تتقارب الطاقة الشمسية (
                {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)} د/ل) مع الحد الأعلى لعبوات ٥ جالون (0.42–0.63 د/ل)،
                بينما تبقى كهرباء الشبكة ({fleetPlan.estimatedGridLcowAedPerL.toFixed(2)} د/ل) الأرخص عند توفرها.
              </>
            ) : (
              <>
                <strong>5-Gallon Note:</strong> On this humid coastal site, off-grid solar (AED{" "}
                {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L) overlaps upper 5-gallon delivery (AED{" "}
                {WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–
                {WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)}/L), while grid AWG (AED{" "}
                {fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L) remains cheaper wherever power exists.
              </>
            )}
          </div>
        </div>

        {/* TRACK 1 ENVIRONMENTAL IMPACT SUMMARY (SCOPE-HONEST HARM REDUCTION) */}
        <div className="rounded-xl bg-teal-50/45 border border-teal-200 px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#0C2D2B]">
              {isAr
                ? `الأثر البيئي السنوي لتلبية ${targetLitersDay} لتر/يوم شرباً (دون ري زراعي)`
                : `Annual Environmental Impact at ${targetLitersDay} L/day Potable Supply`}
            </span>
            <span className="text-[10.5px] text-[#0F766E] font-medium">
              {isAr
                ? "مياه شرب فقط — يستبدل العبوات البلاستيكية أو التناضح العكسي المالح"
                : "Potable drinking water only — no groundwater extraction, zero RO brine"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs tabular-nums">
            <div className="bg-white/90 rounded-lg border border-teal-100 p-2.5">
              <span className="text-[10.5px] text-gray-500 block">
                {isAr ? "البلاستيك البعيد (عند استبدال العبوات)" : "Single-Use PET Displaced"}
              </span>
              <span className="font-mono font-bold text-[#0F766E] text-sm">
                {annualBottles500ml.toLocaleString()} {isAr ? "عبوة/سنة" : "bottles/yr"}
              </span>
              <span className="text-[10.5px] text-gray-600 block">
                ~{annualPlasticKg.toLocaleString()} kg PET/yr (500 mL @ 12 g)
              </span>
            </div>

            <div className="bg-white/90 rounded-lg border border-teal-100 p-2.5">
              <span className="text-[10.5px] text-gray-500 block">
                {isAr ? "المحلول الملحي المالح المُتجنب" : "Aquifer & RO Brine Avoided"}
              </span>
              <span className="font-mono font-bold text-[#0369A1] text-sm">
                {annualTargetLiters.toLocaleString()} L/yr (0 L brine)
              </span>
              <span className="text-[10.5px] text-gray-600 block">
                {isAr
                  ? "صفر تصريف ملحي إلى التربة أو مياه الخليج"
                  : "Zero brine discharge into soil or Gulf coast"}
              </span>
            </div>

            <div className="bg-white/90 rounded-lg border border-teal-100 p-2.5">
              <span className="text-[10.5px] text-gray-500 block">
                {isAr ? "تفادي سوء التموضع وهدر البطاريات" : "Hardware Waste Avoided by Siting"}
              </span>
              <span className="font-mono font-bold text-[#111827] text-sm">
                {inspectedSite.offGridAnnual8760
                  ? inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct >= 0
                    ? isAr
                      ? `+${inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct}٪ بالبطارية الليلية (٣×)`
                      : `+${inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct}% via night battery (3× fleet)`
                    : isAr
                    ? `+${
                        Math.round(
                          ((inspectedSite.offGridAnnual8760.equalCapexMultiUnitPvOnlyLiters -
                            inspectedSite.offGridAnnual8760.batteryFixedTimerLiters) /
                            Math.max(1, inspectedSite.offGridAnnual8760.batteryFixedTimerLiters)) *
                            1000
                        ) / 10
                      }٪ بـ٤× شمس فقط (بلا بطارية)`
                    : `+${
                        Math.round(
                          ((inspectedSite.offGridAnnual8760.equalCapexMultiUnitPvOnlyLiters -
                            inspectedSite.offGridAnnual8760.batteryFixedTimerLiters) /
                            Math.max(1, inspectedSite.offGridAnnual8760.batteryFixedTimerLiters)) *
                            1000
                        ) / 10
                      }% via 4× PV-only (avoids 54 kWh bat)`
                  : `${executiveSummary.ratio}× site spread`}
              </span>
              <span className="text-[10.5px] text-gray-600 block">
                {isAr
                  ? `توجيه الاستثمار مقابل تفاوت ${executiveSummary.ratio}×`
                  : `Avoids ${executiveSummary.ratio}× desert mis-siting loss`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* CARTOGRAPHIC MAP + SELECTED SITE MISMATCH & SEASONAL PROFILE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 nada-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E5E3DC] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-800 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#0F766E]" />
              {isAr
                ? "خريطة مواقع الظفرة — انقر أو مرر للمقارنة"
                : "Al Dhafra Suitability Atlas — Click any settlement"}
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-600">
              <label className="inline-flex items-center gap-1.5 bg-white border border-[#E5E3DC] rounded-lg px-2 py-0.5 text-[11px]">
                <span className="text-gray-500 font-medium">{isAr ? "الموسم:" : "Season:"}</span>
                <select
                  value={monthIdx}
                  onChange={(e) => setMonthIdx(parseInt(e.target.value, 10))}
                  className="bg-transparent font-semibold text-[#0F766E] focus:outline-none"
                >
                  {(isAr ? MONTH_NAMES_AR : MONTH_NAMES_EN).map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>
              </label>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] inline-block" /> ≥140 L/d
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] inline-block" /> ≥100 L/d
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block" /> ≥65 L/d
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#6B7280] inline-block" /> {isAr ? "صحراء" : "Desert"}
              </span>
              <span className="text-[10px] font-mono text-gray-500 bg-white border border-[#E5E3DC] px-1.5 py-0.5 rounded">
                1× GEN-M1
              </span>
            </div>
          </div>

          <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
            {isAr
              ? "اسحب الخريطة ↔ • انقر أي نقطة لعرض التفاصيل"
              : "Swipe map ↔ • Tap any dot to inspect settlement"}
          </div>

          <div className="relative flex-1 bg-[#F4F0E6] overflow-x-auto">
            <svg viewBox="0 0 780 355" className="w-full min-w-[560px] h-[255px] sm:h-[340px] block select-none">
              <defs>
                <radialGradient id="nadaOptimalHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#0F766E" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Arabian Gulf bathymetry bands */}
              <path d="M 0,0 L 780,0 L 780,88 Q 590,74 430,70 Q 220,62 0,104 Z" fill="#D5E7F1" />
              <path d="M 0,0 L 780,0 L 780,62 Q 590,50 430,48 Q 220,42 0,72 Z" fill="#C4DCEB" />
              <path
                d="M 0,104 Q 220,62 430,70 Q 590,74 780,88"
                fill="none"
                stroke="#7EA9C2"
                strokeWidth="1.6"
              />
              <text x="635" y="34" fill="#446C85" fontSize="10" fontWeight="700" letterSpacing="1.2">
                ARABIAN GULF
              </text>

              {/* Subtle Liwa / Rub' al Khali elevation contours */}
              <path
                d="M 60,295 Q 260,245 480,275 T 770,255"
                fill="none"
                stroke="#E5DEC9"
                strokeWidth="1.2"
              />
              <path
                d="M 20,250 Q 240,210 490,232 T 775,212"
                fill="none"
                stroke="#EAE4D3"
                strokeWidth="1"
              />

              {/* Subtle E11 Coastal & E45 Liwa highway corridors */}
              <path
                d="M 45,132 Q 240,108 460,106 T 730,108"
                fill="none"
                stroke="#CFC8B8"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <path
                d="M 555,108 Q 565,195 572,285"
                fill="none"
                stroke="#CFC8B8"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text x="275" y="99" fill="#9A9383" fontSize="8.5" fontFamily="monospace">
                E11 CORRIDOR
              </text>
              <text x="580" y="210" fill="#9A9383" fontSize="8.5" fontFamily="monospace">
                E45 LIWA
              </text>

              {/* Lat/Lon coordinate grid */}
              {[52.0, 52.8, 53.6, 54.4].map((lon) => {
                const p = project(23.5, lon);
                return (
                  <g key={lon}>
                    <line x1={p.x} y1={0} x2={p.x} y2={355} stroke="#E8E2D5" strokeWidth="0.8" />
                    <text x={p.x + 3} y={346} fill="#8C867A" fontSize="9" fontFamily="monospace">
                      {lon.toFixed(1)}°E
                    </text>
                  </g>
                );
              })}
              {[23.0, 23.5, 24.0, 24.5].map((lat) => {
                const p = project(lat, 53.0);
                return (
                  <g key={lat}>
                    <line x1={0} y1={p.y} x2={780} y2={p.y} stroke="#E8E2D5" strokeWidth="0.8" />
                    <text x={8} y={p.y - 4} fill="#8C867A" fontSize="9" fontFamily="monospace">
                      {lat.toFixed(1)}°N
                    </text>
                  </g>
                );
              })}

              {atlas.sites.map((site) => {
                const pt = project(site.lat, site.lon);
                const genM1Monthly =
                  monthIdx === 0
                    ? site.annualAvgDailyLiters
                    : site.monthly[monthIdx - 1].avgDailyLiters;
                const col = yieldColor(genM1Monthly);
                const r = Math.max(5.5, Math.min(12.5, 4.2 + genM1Monthly / 21));
                const isSelected = site.id === inspectedSite.id;
                const isHovered = site.id === hoveredSiteId;

                return (
                  <g
                    key={site.id}
                    onClick={() => selectAtlasSite(site.id)}
                    onMouseEnter={() => setHoveredSiteId(site.id)}
                    onMouseLeave={() => setHoveredSiteId(null)}
                    className="cursor-pointer"
                  >
                    {genM1Monthly >= 110 && (
                      <circle cx={pt.x} cy={pt.y} r={r + 13} fill="url(#nadaOptimalHalo)" />
                    )}
                    {isSelected && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={r + 6}
                        fill="none"
                        stroke="#0F766E"
                        strokeWidth="1.8"
                        className="nada-map-pulse"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? r + 1.5 : r}
                      fill={col}
                      fillOpacity={isSelected || isHovered ? 1 : 0.88}
                      stroke="#FFFFFF"
                      strokeWidth={isSelected ? "2" : "1.5"}
                    />
                    <text
                      x={
                        pt.x +
                        (LABEL_LAYOUT[site.id]?.dxSign ?? 1) * (r + 5)
                      }
                      y={pt.y + (LABEL_LAYOUT[site.id]?.dy ?? 3.5)}
                      textAnchor={LABEL_LAYOUT[site.id]?.anchor ?? "start"}
                      fill="#111827"
                      fontSize={isSelected ? "10.5" : "9.2"}
                      fontWeight={isSelected ? "700" : "500"}
                    >
                      {isAr ? site.nameAr.split("(")[0].trim() : site.nameEn.split("(")[0].trim()}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Interactive Hover Card inside Map Frame (desktop only so phone taps don't stick) */}
            {hoveredSite && (
              <div className="hidden sm:block pointer-events-none absolute bottom-3 left-3 bg-[#0C2D2B]/95 text-white rounded-xl px-3.5 py-2.5 text-xs shadow-lg border border-[#1E5954] backdrop-blur-sm tabular-nums">
                <div className="font-bold">
                  {isAr ? hoveredSite.nameAr : hoveredSite.nameEn}{" "}
                  <span className="text-[#D4B483] font-normal">
                    ({isAr ? hoveredSite.zoneAr : hoveredSite.zone})
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono text-teal-100 mt-1">
                  <span>{getSiteMetric(hoveredSite).dailyLiters} L/d</span>
                  <span>•</span>
                  <span>
                    RH {hoveredSite.daytimeMeanRhPct}% → {hoveredSite.nighttimeMeanRhPct}%
                  </span>
                  <span>•</span>
                  <span>
                    AED{" "}
                    {(
                      hoveredSite.offGridAnnual8760?.annualOffGridLcowAedPerL ??
                      recommendOffGridSystem(
                        hoveredSite.annualAvgDailyLiters,
                        hoveredSite,
                        plannerModel
                      ).estimatedOffGridLcowAedPerL
                    ).toFixed(2)}
                    /L (8,760h)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Selected Town Solar-Humidity Mismatch & 12-Month Breakdown */}
        <div className="lg:col-span-5 nada-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] ${zoneBadgeStyle(inspectedSite.zone)}`}>
                    {isAr ? inspectedSite.zoneAr : inspectedSite.zone}
                  </span>
                  {inspectedSite.elevationM} m ASL
                </span>
                <h3 className="text-base sm:text-lg font-bold text-[#111827] mt-1">
                  {isAr ? inspectedSite.nameAr : inspectedSite.nameEn}
                </h3>
              </div>
              <span className="font-mono text-xs text-gray-500 bg-[#FAF9F6] border border-[#EFECE6] px-2 py-1 rounded-lg">
                {inspectedSite.lat.toFixed(3)}°N, {inspectedSite.lon.toFixed(3)}°E
              </span>
            </div>

            {/* Solar vs Humidity Phase Mismatch Box */}
            <div className="mt-3 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E3DC] space-y-2 text-xs">
              <div className="flex justify-between font-semibold text-gray-700">
                <span>
                  {isAr ? "تباين الرطوبة: النهار مقابل الليل" : "Diurnal RH Swing (Day vs Night)"}
                </span>
                <span className="font-mono text-[#0369A1]">
                  {inspectedSite.daytimeMeanRhPct}% Day → {inspectedSite.nighttimeMeanRhPct}% Night
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <div>
                  <div className="h-2.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all"
                      style={{ width: `${inspectedSite.daytimeMeanRhPct}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] text-gray-500 block mt-1">
                    {isAr ? "ذروة الشمس نهاراً (١٠–١٦)" : "Midday Solar Peak (10–16h)"}
                  </span>
                </div>
                <div>
                  <div className="h-2.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] rounded-full transition-all"
                      style={{ width: `${inspectedSite.nighttimeMeanRhPct}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] text-gray-500 block mt-1">
                    {isAr ? "ذروة الرطوبة ليلاً (٢٢–٠٦)" : "Nocturnal Moisture Peak (22–06h)"}
                  </span>
                </div>
              </div>
            </div>

            {/* 8,760h Full-Year Fair Counterfactual & Dust Lockout Summary */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] tabular-nums">
              {inspectedSite.offGridAnnual8760 && (
                <div className="p-2.5 rounded-xl bg-teal-50/60 border border-teal-200 space-y-0.5">
                  <span className="font-semibold text-teal-950 block">
                    {isAr
                      ? "مقارنة ٨,٧٦٠ ساعة بنفس التكلفة"
                      : "8,760h Fair Counterfactual"}
                  </span>
                  <span className="font-mono font-bold text-[#0F766E] block">
                    {inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct >= 0 ? "+" : ""}
                    {inspectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct}% Bat+Timer vs 4× PV-Only
                  </span>
                  <span className="text-gray-600 block">
                    {inspectedSite.offGridAnnual8760.batteryFixedTimerLiters.toLocaleString()} vs{" "}
                    {inspectedSite.offGridAnnual8760.equalCapexMultiUnitPvOnlyLiters.toLocaleString()}{" "}
                    L/yr • W: AED {inspectedSite.offGridAnnual8760.winterLcowAedPerL.toFixed(2)} / S:{" "}
                    {inspectedSite.offGridAnnual8760.summerLcowAedPerL.toFixed(2)}
                  </span>
                </div>
              )}

              {inspectedSite.dustStats && (
                <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-0.5">
                  <span className="font-semibold text-amber-950 block">
                    {isAr
                      ? "ميزة أمان الغبار السنوية (PM₁₀)"
                      : "Dust Safety Trade-off (2025 CAMS)"}
                  </span>
                  <span className="font-mono font-bold text-[#B45309] block">
                    {inspectedSite.dustStats.hoursAbove150}h ≥150 ({inspectedSite.dustStats.waterForfeitedPctAt150}% L paused)
                  </span>
                  <span className="text-gray-600 block">
                    At 100 µg/m³: {inspectedSite.dustStats.hoursAbove100}h ({inspectedSite.dustStats.waterForfeitedPctAt100}% L forfeited)
                  </span>
                </div>
              )}
            </div>

            {/* 12-Month Bar Chart */}
            <div className="mt-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-semibold text-gray-700">
                  {isAr
                    ? "الإنتاج الشهري لعام 2025 (GEN-M1 لتر/يوم)"
                    : "2025 Monthly GEN-M1 Yield Profile (L/day)"}
                </span>
                {monthIdx > 0 && (
                  <button
                    onClick={() => setMonthIdx(0)}
                    className="text-[11px] text-[#0F766E] font-medium hover:underline"
                  >
                    {isAr ? "إعادة للسنوي" : "Reset to Annual"}
                  </button>
                )}
              </div>
              <div className="flex items-end gap-1.5 h-28 pt-3 px-2.5 bg-[#FAF9F6] border border-[#EFECE6] rounded-xl">
                {inspectedSite.monthly.map((m) => {
                  const hPct = Math.max(8, (m.avgDailyLiters / maxInspectedMonthL) * 100);
                  const activeM = monthIdx === m.month;
                  return (
                    <div
                      key={m.month}
                      title={`${isAr ? MONTH_NAMES_AR[m.month] : MONTH_NAMES_EN[m.month]}: ${m.avgDailyLiters} L/d | ${m.avgLitersPerKwh} L/kWh | Mean RH ${m.meanRhPct}%`}
                      onClick={() => setMonthIdx(monthIdx === m.month ? 0 : m.month)}
                      className="flex-1 flex flex-col items-center justify-end h-full cursor-pointer group"
                    >
                      <div
                        style={{
                          height: `${hPct}%`,
                          backgroundColor: activeM ? "#0C2D2B" : yieldColor(m.avgDailyLiters),
                        }}
                        className="w-full rounded-t-md transition-all opacity-85 group-hover:opacity-100"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-gray-500 mt-1 px-1">
                <span>{isAr ? "يناير" : "Jan"}</span>
                <span>{isAr ? "أبريل" : "Apr"}</span>
                <span>{isAr ? "يوليو" : "Jul"}</span>
                <span>{isAr ? "أكتوبر" : "Oct"}</span>
                <span>{isAr ? "ديسمبر" : "Dec"}</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              const single = toPerUnitSizing(
                fleetPlan.unitsNeeded,
                fleetPlan.recommendedPvKwp,
                fleetPlan.recommendedBatteryKwh
              );
              onLoadSiteInForecast(inspectedSite, plannerModelId, single.pvKwp, single.batteryKwh);
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-semibold transition shadow-sm"
          >
            <MapPin className="w-4 h-4" />
            {isAr
              ? `محاكاة ٤٨ ساعة للوحدة (1×) — ${inspectedSite.nameAr}`
              : `Open 48h Forecast & Solar Sim (1× unit) — ${inspectedSite.nameEn.split("(")[0].trim()}`}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 20-SITE RANKED TABLE WITH SIMPLE VS ENGINEERING VIEW TOGGLE */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E3DC] bg-[#FAF9F6] flex flex-wrap justify-between items-center gap-3 text-xs">
          <div>
            <span className="font-bold text-[#111827] block">
              {isAr
                ? `ترتيب مواقع الظفرة (${MONTH_NAMES_AR[monthIdx]} • ${plannerModel.name})`
                : `Al Dhafra Site Suitability Matrix (${MONTH_NAMES_EN[monthIdx]} • ${plannerModel.name})`}
            </span>
            <span className="text-[11px] text-gray-500">
              {isAr
                ? `تحليل 2025 (٨,٧٦٠ ساعة/موقع) • حساسية الطاقة ${secStressKwhPerL.toFixed(2)} ك.و.س/لتر`
                : `2025 ERA5 (8,760h/site) • Power assumptions @ ${secStressKwhPerL.toFixed(2)} kWh/L`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-white border border-[#E5E3DC] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setEngineeringMode(false)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                  !engineeringMode ? "bg-[#0F766E] text-white" : "text-gray-600 hover:bg-[#F8F7F4]"
                }`}
              >
                {isAr ? "عرض مبسط" : "Simple View"}
              </button>
              <button
                type="button"
                onClick={() => setEngineeringMode(true)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                  engineeringMode ? "bg-[#0F766E] text-white" : "text-gray-600 hover:bg-[#F8F7F4]"
                }`}
              >
                {isAr ? "هندسي ومعادلات" : "Engineering"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-white border border-[#E5E3DC] rounded-xl p-1">
              {(
                [
                  ["all", isAr ? "الكل (٢٠)" : "All (20)"],
                  ["coastal", isAr ? "ساحلي وجزر" : "Island & Coastal"],
                  ["inland", isAr ? "داخلي" : "Inland"],
                  ["desert", isAr ? "واحات وصحراء" : "Oasis & Desert"],
                ] as const
              ).map(([zKey, zLabel]) => (
                <button
                  key={zKey}
                  onClick={() => setZoneFilter(zKey)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                    zoneFilter === zKey
                      ? "bg-[#0C2D2B] text-white"
                      : "text-gray-600 hover:bg-[#F8F7F4]"
                  }`}
                >
                  {zLabel}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Card View (< md) so phone users browse all 20 sites without tiny horizontal scrolling */}
        <div className="md:hidden divide-y divide-[#EFECE6]">
          {sortedSites.map((s, idx) => {
            const m = getSiteMetric(s);
            const sitePlan = recommendOffGridSystem(
              targetLitersDay,
              s,
              plannerModel,
              secStressKwhPerL
            );
            const single = toPerUnitSizing(
              sitePlan.unitsNeeded,
              sitePlan.recommendedPvKwp,
              sitePlan.recommendedBatteryKwh
            );
            const rowLcow =
              secStressKwhPerL === 0.2 && plannerModelId === "gen-m1" && s.offGridAnnual8760
                ? s.offGridAnnual8760.annualOffGridLcowAedPerL
                : sitePlan.estimatedOffGridLcowAedPerL;
            const rowVerdict = getSiteVerdict(rowLcow);
            const active = s.id === inspectedSite.id;
            return (
              <div
                key={`mob-${s.id}`}
                onClick={() => selectAtlasSite(s.id)}
                className={`p-3.5 space-y-2.5 cursor-pointer transition tabular-nums ${
                  active ? "bg-teal-50/75" : "bg-white hover:bg-[#FAF9F6]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-gray-400">#{idx + 1}</span>
                      <span className="font-bold text-sm text-[#111827] truncate">
                        {isAr ? s.nameAr : s.nameEn}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-medium ${zoneBadgeStyle(
                          s.zone
                        )}`}
                      >
                        {isAr ? s.zoneAr : s.zone}
                      </span>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-medium ${rowVerdict.tone}`}
                      >
                        {isAr
                          ? rowLcow <= 0.65
                            ? "ممتاز"
                            : rowLcow <= 0.95
                            ? "مواقع نائية"
                            : "مكلف"
                          : rowLcow <= 0.65
                          ? "Best Fit"
                          : rowLcow <= 0.95
                          ? "Remote Niche"
                          : "Last Resort"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onLoadSiteInForecast(s, plannerModelId, single.pvKwp, single.batteryKwh);
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold"
                  >
                    {isAr ? "تشغيل ←" : "Simulate →"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE6] p-2 text-[11px]">
                  <div>
                    <span className="text-gray-500 text-[10px] block">{isAr ? "الإنتاج" : "Yield"}</span>
                    <span className="font-mono font-bold text-[#0F766E]">{m.dailyLiters} L/d</span>
                  </div>
                  <div>
                    <span className="text-gray-500 text-[10px] block">{isAr ? "شمس + بطارية" : "1× Solar+Bat"}</span>
                    <span className="font-mono font-semibold text-gray-800">
                      {single.pvKwp}kW / {single.batteryKwh}kWh
                    </span>
                  </div>
                  <div className="text-end">
                    <span className="text-gray-500 text-[10px] block">{isAr ? "التكلفة" : "Off-Grid"}</span>
                    <span className="font-mono font-bold text-[#111827]">AED {rowLcow.toFixed(2)}/L</span>
                  </div>
                </div>

                {engineeringMode && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-mono text-gray-600">
                    <span>{m.eff} L/kWh</span>
                    <span>• RH {s.daytimeMeanRhPct}%/{s.nighttimeMeanRhPct}%</span>
                    <span>• Noise {s.backtest.oracleCapturePct}%</span>
                    {s.dustStats && <span>• Dust {s.dustStats.hoursAbove150}h</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500 bg-[#FCFBF9]">
                <th className="py-2.5 px-4 text-start font-medium">#</th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "الموقع" : "Location"}
                </th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {isAr ? "النطاق" : "Zone"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "الإنتاج اليومي" : "Daily Yield"}
                </th>
                {!engineeringMode ? (
                  <>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "شمس وبطارية (١ وحدة)" : "1× Solar + Bat"}
                    </th>
                    <th className="py-2.5 px-4 text-end font-medium">
                      {isAr ? "التكلفة بالدرهم/لتر" : "Off-Grid Cost"}
                    </th>
                    <th className="py-2.5 px-3 text-start font-medium">
                      {isAr ? "الملاءمة" : "Suitability"}
                    </th>
                  </>
                ) : (
                  <>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "كفاءة الطاقة" : "Efficiency"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "نهار / ليل RH" : "Day / Night RH"}
                    </th>
                    <th
                      className="py-2.5 px-3 text-end font-medium"
                      title={
                        isAr
                          ? "اختبار حقن ضوضاء اصطناعية عبر بيانات 2025 ERA5؛ الاختبار الحقيقي لتوقعات ٢٤ ساعة (97.1٪) يغطي مزيرعة فقط في النصف الثاني 2025"
                          : "Synthetic noise-injection test across 2025 ERA5; real 24h archived-forecast backtest (97.1%) covers Mezaira'a H2 2025 only"
                      }
                    >
                      {isAr ? "التقاط الذروة (اختبار ضوضاء)" : "Oracle Capture (noise test)"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "مؤقت ١٠ ك.و.س" : "Timer 10kWh"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-medium">
                      {isAr ? "غبار ≥١٥٠" : "Dust ≥150h"}
                    </th>
                    <th className="py-2.5 px-4 text-end font-medium">
                      {isAr ? "تكلفة ٨,٧٦٠ س" : "8,760h LCOW (1×)"}
                    </th>
                  </>
                )}
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "محاكاة" : "Action"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {sortedSites.map((s, idx) => {
                const m = getSiteMetric(s);
                const sitePlan = recommendOffGridSystem(
                  targetLitersDay,
                  s,
                  plannerModel,
                  secStressKwhPerL
                );
                const single = toPerUnitSizing(
                  sitePlan.unitsNeeded,
                  sitePlan.recommendedPvKwp,
                  sitePlan.recommendedBatteryKwh
                );
                const rowLcow =
                  secStressKwhPerL === 0.2 && plannerModelId === "gen-m1" && s.offGridAnnual8760
                    ? s.offGridAnnual8760.annualOffGridLcowAedPerL
                    : sitePlan.estimatedOffGridLcowAedPerL;
                const rowVerdict = getSiteVerdict(rowLcow);
                const barPct = Math.max(8, Math.round((m.dailyLiters / maxMetricDailyLiters) * 100));
                return (
                  <tr
                    key={s.id}
                    onClick={() => selectAtlasSite(s.id)}
                    className={`cursor-pointer transition ${
                      s.id === inspectedSite.id ? "bg-teal-50/75" : "hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono text-gray-500">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#111827]">
                      {isAr ? s.nameAr : s.nameEn}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${zoneBadgeStyle(
                          s.zone
                        )}`}
                      >
                        {isAr ? s.zoneAr : s.zone}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="hidden sm:block w-14 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${barPct}%`,
                              backgroundColor: yieldColor(
                                monthIdx === 0
                                  ? s.annualAvgDailyLiters
                                  : s.monthly[monthIdx - 1].avgDailyLiters
                              ),
                            }}
                          />
                        </div>
                        <span>{m.dailyLiters} L/d</span>
                      </div>
                    </td>
                    {!engineeringMode ? (
                      <>
                        <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                          {single.pvKwp} kWp + {single.batteryKwh} kWh
                        </td>
                        <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                          AED {rowLcow.toFixed(2)}/L
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-medium whitespace-nowrap ${rowVerdict.tone}`}
                          >
                            {isAr
                              ? rowLcow <= 0.65
                                ? "ممتاز"
                                : rowLcow <= 0.95
                                ? "مواقع نائية"
                                : "مكلف"
                              : rowLcow <= 0.65
                              ? "Best Fit"
                              : rowLcow <= 0.95
                              ? "Remote Niche"
                              : "Last Resort"}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                          {m.eff} L/kWh
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono text-[#0369A1]">
                          {s.daytimeMeanRhPct}% / {s.nighttimeMeanRhPct}%
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                          {s.backtest.oracleCapturePct}%
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono text-gray-700">
                          {s.backtest.fixedTimerOracleCapturePct}%
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono text-[#B45309]">
                          {s.dustStats ? `${s.dustStats.hoursAbove150}h` : "—"}
                        </td>
                        <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                          AED {rowLcow.toFixed(2)}/L
                        </td>
                      </>
                    )}
                    <td className="py-2.5 px-4 text-end">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onLoadSiteInForecast(s, plannerModelId, single.pvKwp, single.batteryKwh);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F2EC] hover:bg-[#0F766E] hover:text-white text-[#0F766E] font-medium transition"
                      >
                        {isAr ? "تشغيل ←" : "Simulate →"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
