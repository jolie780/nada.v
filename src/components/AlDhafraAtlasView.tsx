"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, BatteryCharging, MapPin, Sun } from "lucide-react";
import { MA_HAWA_MODELS, getAwgModel } from "@/lib/awgModels";
import { recommendOffGridSystem } from "@/lib/solarSizing";
import type { AtlasDataset, AtlasSite } from "@/lib/types";

interface AlDhafraAtlasViewProps {
  atlas: AtlasDataset;
  selectedSiteId: string;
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
  const y = (1 - (lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * 340;
  return { x, y };
}

function yieldColor(litersPerDay: number): string {
  if (litersPerDay >= 140) return "#0F766E";
  if (litersPerDay >= 100) return "#0284C7";
  if (litersPerDay >= 65) return "#D97706";
  return "#9CA3AF";
}

export default function AlDhafraAtlasView({
  atlas,
  selectedSiteId,
  onLoadSiteInForecast,
  lang,
}: AlDhafraAtlasViewProps) {
  const [monthIdx, setMonthIdx] = useState<number>(0);
  const [inspectedId, setInspectedId] = useState<string>(selectedSiteId);
  const [targetLitersDay, setTargetLitersDay] = useState<number>(400);
  const [plannerModelId, setPlannerModelId] = useState<string>("gen-m1");

  const isAr = lang === "ar";
  const plannerModel = useMemo(() => getAwgModel(plannerModelId), [plannerModelId]);

  const inspectedSite = useMemo(
    () => atlas.sites.find((s) => s.id === inspectedId) ?? atlas.sites[0],
    [atlas.sites, inspectedId]
  );

  const fleetPlan = useMemo(
    () => recommendOffGridSystem(targetLitersDay, inspectedSite, plannerModel),
    [targetLitersDay, inspectedSite, plannerModel]
  );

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
    return [...atlas.sites].sort(
      (a, b) => getSiteMetric(b).dailyLiters - getSiteMetric(a).dailyLiters
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas.sites, monthIdx, plannerModelId]);

  const maxInspectedMonthL = Math.max(
    180,
    ...inspectedSite.monthly.map((m) => m.avgDailyLiters)
  );

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* EXECUTIVE FLEET & OFF-GRID SITING PLANNER */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] mb-1">
              {isAr
                ? "أداة التخطيط الإقليمي • أين ننشر الوحدات وكم نحتاج من الطاقة الشمسية؟"
                : "Regional Siting & Sizing Planner • Where & How to Deploy AWGs in Al Dhafra"}
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[#111827]">
              {isAr
                ? "أطلس الظفرة للطاقة الشمسية وملاءمة حصاد المياه (٢٠ موقعاً — ٢٠٢٥)"
                : "Al Dhafra Solar-Humidity Suitability Atlas (20 Real Sites • 2025 ERA5)"}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {atlas.dataSource}
            </p>
          </div>

          {/* Planner Inputs: Target Demand + Model + Season */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto lg:min-w-[540px]">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-gray-700">{isAr ? "الاحتياج اليومي" : "Target Demand"}</span>
                <span className="font-mono text-[#0F766E]">{targetLitersDay} L/d</span>
              </div>
              <input
                type="range"
                min={50}
                max={3000}
                step={50}
                value={targetLitersDay}
                onChange={(e) => setTargetLitersDay(parseInt(e.target.value, 10))}
                className="w-full nada-slider"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isAr ? "طراز ماء الهوا" : "Ma Hawa Model"}
              </label>
              <select
                value={plannerModelId}
                onChange={(e) => setPlannerModelId(e.target.value)}
                className="w-full bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg px-2 py-1.5 text-xs font-medium text-gray-900"
              >
                {MA_HAWA_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.ratedLitersPerDay} L/d)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-gray-700">{isAr ? "الشهر" : "Month"}</span>
                <span className="text-[#0F766E]">
                  {isAr ? MONTH_NAMES_AR[monthIdx] : MONTH_NAMES_EN[monthIdx]}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={monthIdx}
                onChange={(e) => setMonthIdx(parseInt(e.target.value, 10))}
                className="w-full nada-slider"
              />
            </div>
          </div>
        </div>

        {/* Recommended Off-Grid Deployment Sizing & Economics Summary for Inspected Location */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-[#EFECE6] tabular-nums">
          <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC]">
            <span className="text-[11px] text-gray-500 block">
              {isAr
                ? `عدد وحدات ${plannerModel.name} المطلوبة`
                : `Units Needed (${inspectedSite.nameEn.split("(")[0].trim()})`}
            </span>
            <span className="text-lg font-bold font-mono text-[#111827]">
              {fleetPlan.unitsNeeded}× {plannerModel.name.replace("Ma Hawa ", "")}
            </span>
            <span className="text-[11px] text-gray-600 block">
              ~{fleetPlan.expectedDailyLitersPerUnit} L/d {isAr ? "لكل وحدة" : "per unit avg"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC]">
            <span className="text-[11px] text-gray-500 flex items-center gap-1">
              <Sun className="w-3.5 h-3.5 text-amber-600" />
              {isAr ? "ألواح الطاقة الشمسية المطلوبة" : "Recommended Solar PV"}
            </span>
            <span className="text-lg font-bold font-mono text-[#111827]">
              {fleetPlan.recommendedPvKwp} kWp
            </span>
            <span className="text-[11px] text-gray-600 block">
              {inspectedSite.meanPeakSunHours} {isAr ? "ساعة ذروة شمسية/يوم" : "peak sun hrs/day"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC]">
            <span className="text-[11px] text-gray-500 flex items-center gap-1">
              <BatteryCharging className="w-3.5 h-3.5 text-[#0F766E]" />
              {isAr ? "بطارية تخزين للعمل الليلي" : "LiFePO₄ Night Battery"}
            </span>
            <span className="text-lg font-bold font-mono text-[#0F766E]">
              {fleetPlan.recommendedBatteryKwh} kWh
            </span>
            <span className="text-[11px] text-gray-600 block">
              {isAr
                ? `رطوبة نهار ${inspectedSite.daytimeMeanRhPct}% ← ليل ${inspectedSite.nighttimeMeanRhPct}%`
                : `Day RH ${inspectedSite.daytimeMeanRhPct}% → Night ${inspectedSite.nighttimeMeanRhPct}%`}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC]">
            <span className="text-[11px] text-gray-500 block">
              {isAr ? "التكلفة الرأسمالية التقديرية" : "Est. System CAPEX (AED)"}
            </span>
            <span className="text-lg font-bold font-mono text-[#111827]">
              AED {fleetPlan.estimatedCapexAed.toLocaleString()}
            </span>
            <span className="text-[11px] text-gray-600 block">
              {fleetPlan.bottledWaterPaybackYears
                ? isAr
                  ? `استرداد ~${fleetPlan.bottledWaterPaybackYears} سنة مقابل المعبأ`
                  : `~${fleetPlan.bottledWaterPaybackYears} yr payback vs bottled`
                : isAr
                ? "تقدير تخطيطي"
                : "Indicative UAE estimate"}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200">
            <span className="text-[11px] text-teal-900 block">
              {isAr ? "تكلفة اللتر المستوية (LCOW)" : "Indicative LCOW (AED/L)"}
            </span>
            <span className="text-lg font-bold font-mono text-[#0F766E]">
              AED {fleetPlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L
            </span>
            <span className="text-[11px] text-teal-900 block">
              {isAr
                ? `شبكة كهرباء: AED ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L`
                : `Grid AED ${fleetPlan.estimatedGridLcowAedPerL.toFixed(2)}/L • Bottled 1.0–2.0`}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-gray-500 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg px-3 py-2">
          {isAr
            ? "تقدير تخطيطي إماراتي (PV 3,200 درهم/kWp، بطارية 1,350 درهم/kWh، عمر 10 سنوات): مجدٍ لاستبدال المياه المعبأة (1.0–2.0 درهم/لتر) وبعض المواقع النائية، وليس منافساً لتحلية الآبار الزراعية الرخيصة (0.02–0.05 درهم/لتر) أو صهاريج المياه (0.05–0.12 درهم/لتر)."
            : "Indicative UAE planning estimate (not a Ma Hawa quote). Economical vs. bottled drinking water (AED 1.0–2.0/L); NOT competitive with bulk farm RO (AED 0.02–0.05/L) or cheap trucked water (AED 0.05–0.12/L)."}
        </p>
      </div>

      {/* MAP + SELECTED SITE MISMATCH & SEASONAL PROFILE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E3DC] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-800">
              {isAr
                ? "انقر على أي مدينة لمقارنة ملاءمتها وتكلفة الطاقة"
                : "Click any Al Dhafra settlement to inspect suitability & sizing"}
            </span>
            <div className="flex items-center gap-3 text-[11px] text-gray-600">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] inline-block" /> Optimal
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] inline-block" /> Good
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block" /> Night-Only
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF] inline-block" /> Low
              </span>
            </div>
          </div>

          <svg viewBox="0 0 780 340" className="w-full h-[320px] block bg-[#F5F2EB]">
            <path
              d="M 0,0 L 780,0 L 780,95 Q 590,82 430,78 Q 220,70 0,108 Z"
              fill="#DCEBF3"
            />
            <path
              d="M 0,108 Q 220,70 430,78 Q 590,82 780,95"
              fill="none"
              stroke="#8EB7CE"
              strokeWidth="1.5"
            />
            <text x="645" y="42" fill="#4B728A" fontSize="10" fontWeight="600">
              ARABIAN GULF
            </text>

            {[52.0, 52.8, 53.6, 54.4].map((lon) => {
              const p = project(23.5, lon);
              return (
                <g key={lon}>
                  <line x1={p.x} y1={0} x2={p.x} y2={340} stroke="#E6E1D6" strokeWidth="1" />
                  <text x={p.x + 3} y={332} fill="#8C867A" fontSize="9" fontFamily="monospace">
                    {lon.toFixed(1)}°E
                  </text>
                </g>
              );
            })}
            {[23.0, 23.5, 24.0, 24.5].map((lat) => {
              const p = project(lat, 53.0);
              return (
                <g key={lat}>
                  <line x1={0} y1={p.y} x2={780} y2={p.y} stroke="#E6E1D6" strokeWidth="1" />
                  <text x={8} y={p.y - 3} fill="#8C867A" fontSize="9" fontFamily="monospace">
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
              const r = Math.max(5.5, Math.min(13, 4 + genM1Monthly / 20));
              const isSelected = site.id === inspectedSite.id;

              return (
                <g
                  key={site.id}
                  onClick={() => setInspectedId(site.id)}
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={r + 5}
                      fill="none"
                      stroke="#111827"
                      strokeWidth="1.6"
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={r}
                    fill={col}
                    fillOpacity="0.88"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <text
                    x={pt.x + r + 4}
                    y={pt.y + 3.5}
                    fill="#111827"
                    fontSize="9.5"
                    fontWeight={isSelected ? "700" : "500"}
                  >
                    {isAr ? site.nameAr.split("(")[0].trim() : site.nameEn.split("(")[0].trim()}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Town Solar-Humidity Mismatch & 12-Month Breakdown */}
        <div className="lg:col-span-5 bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                  {isAr ? inspectedSite.zoneAr : inspectedSite.zone} • {inspectedSite.elevationM} m ASL
                </span>
                <h3 className="text-base font-bold text-[#111827] mt-0.5">
                  {isAr ? inspectedSite.nameAr : inspectedSite.nameEn}
                </h3>
              </div>
              <span className="font-mono text-xs text-gray-500">
                {inspectedSite.lat.toFixed(3)}°N, {inspectedSite.lon.toFixed(3)}°E
              </span>
            </div>

            {/* Solar vs Humidity Phase Mismatch Box */}
            <div className="mt-3 p-3 rounded-lg bg-[#FAF9F6] border border-[#E5E3DC] space-y-1.5 text-xs">
              <div className="flex justify-between font-medium text-gray-700">
                <span>
                  {isAr ? "تباين الرطوبة: النهار مقابل الليل" : "Solar vs. Humidity Mismatch"}
                </span>
                <span className="font-mono text-[#0369A1]">
                  {inspectedSite.daytimeMeanRhPct}% Day vs {inspectedSite.nighttimeMeanRhPct}% Night
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${inspectedSite.daytimeMeanRhPct}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] text-gray-500">
                    {isAr ? "متوسط نهاراً (١٠–١٦)" : "Midday Solar Peak (10–16h)"}
                  </span>
                </div>
                <div>
                  <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E]"
                      style={{ width: `${inspectedSite.nighttimeMeanRhPct}%` }}
                    />
                  </div>
                  <span className="text-[10.5px] text-gray-500">
                    {isAr ? "متوسط ليلاً (٢٢–٠٦)" : "Nocturnal Humidity Peak (22–06h)"}
                  </span>
                </div>
              </div>
            </div>

            {/* 12-Month Bar Chart */}
            <div className="mt-4">
              <span className="text-xs font-semibold text-gray-700 block mb-2">
                {isAr
                  ? "الإنتاج الشهري الحقيقي لعام 2025 (GEN-M1 لتر/يوم)"
                  : "2025 Monthly GEN-M1 Yield Profile (L/day)"}
              </span>
              <div className="flex items-end gap-1.5 h-28 pt-3 px-2 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg">
                {inspectedSite.monthly.map((m) => {
                  const hPct = Math.max(8, (m.avgDailyLiters / maxInspectedMonthL) * 100);
                  const activeM = monthIdx === m.month;
                  return (
                    <div
                      key={m.month}
                      title={`${MONTH_NAMES_EN[m.month]}: ${m.avgDailyLiters} L/d | ${m.avgLitersPerKwh} L/kWh | Mean RH ${m.meanRhPct}%`}
                      onClick={() => setMonthIdx(m.month)}
                      className="flex-1 flex flex-col items-center justify-end h-full cursor-pointer group"
                    >
                      <div
                        style={{
                          height: `${hPct}%`,
                          backgroundColor: activeM ? "#111827" : yieldColor(m.avgDailyLiters),
                        }}
                        className="w-full rounded-t transition-opacity opacity-85 group-hover:opacity-100"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-gray-500 mt-1 px-1">
                <span>Jan</span>
                <span>Apr</span>
                <span>Jul</span>
                <span>Oct</span>
                <span>Dec</span>
              </div>
            </div>
          </div>

          <button
            onClick={() =>
              onLoadSiteInForecast(
                inspectedSite,
                plannerModelId,
                fleetPlan.recommendedPvKwp,
                fleetPlan.recommendedBatteryKwh
              )
            }
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-semibold transition"
          >
            <MapPin className="w-4 h-4" />
            {isAr
              ? `تشغيل محاكاة الـ 48 ساعة + الطاقة الشمسية لـ ${inspectedSite.nameAr}`
              : `Open 48h Forecast & Solar Simulator for ${inspectedSite.nameEn.split("(")[0].trim()}`}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 20-SITE RANKED TABLE */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E3DC] bg-[#FAF9F6] flex flex-wrap justify-between items-center gap-2 text-xs">
          <span className="font-semibold text-[#111827]">
            {isAr
              ? `ترتيب جميع مواقع الظفرة (${MONTH_NAMES_AR[monthIdx]} • ${plannerModel.name})`
              : `All 20 Al Dhafra Sites Ranked (${MONTH_NAMES_EN[monthIdx]} • ${plannerModel.name})`}
          </span>
          <span className="text-gray-500">
            {isAr
              ? "تحليل 2025 (٨,٧٦٠ ساعة/موقع) + دقة التنبؤ التاريخي"
              : "2025 ERA5 (8,760h/site) + 365-Day Backtest"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">#</th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "الموقع" : "Location"}
                </th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "النطاق" : "Zone"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "الإنتاج اليومي" : "Daily Yield"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "كفاءة الطاقة" : "Efficiency"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "نهار / ليل RH" : "Day / Night RH"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "التقاط الذروة ٢٠٢٥" : "2025 Oracle Capture"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "مؤقت ليلي" : "vs Fixed Timer"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "تكلفة اللتر (شمس)" : "Est. LCOW"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "محاكاة" : "Simulate"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {sortedSites.map((s, idx) => {
                const m = getSiteMetric(s);
                const sitePlan = recommendOffGridSystem(targetLitersDay, s, plannerModel);
                return (
                  <tr
                    key={s.id}
                    onClick={() => setInspectedId(s.id)}
                    className={`cursor-pointer transition ${
                      s.id === inspectedSite.id ? "bg-teal-50/70" : "hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono text-gray-500">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-medium text-[#111827]">
                      {isAr ? s.nameAr : s.nameEn}
                    </td>
                    <td className="py-2.5 px-4 text-gray-600">{isAr ? s.zoneAr : s.zone}</td>
                    <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                      {m.dailyLiters} L/d
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-gray-800">
                      {m.eff} L/kWh
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-[#0369A1]">
                      {s.daytimeMeanRhPct}% / {s.nighttimeMeanRhPct}%
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-gray-800">
                      {s.backtest.oracleCapturePct}%
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-gray-700">
                      {s.backtest.gainVsFixedTimerPct >= 0 ? "+" : ""}
                      {s.backtest.gainVsFixedTimerPct}%
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                      AED {sitePlan.estimatedOffGridLcowAedPerL.toFixed(2)}/L
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onLoadSiteInForecast(
                            s,
                            plannerModelId,
                            sitePlan.recommendedPvKwp,
                            sitePlan.recommendedBatteryKwh
                          );
                        }}
                        className="text-[#0F766E] font-medium hover:underline"
                      >
                        {isAr ? "فتح ←" : "Open →"}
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
