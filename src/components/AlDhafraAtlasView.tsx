"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, MapPin } from "lucide-react";
import type { AtlasDataset, AtlasSite } from "@/lib/types";

interface AlDhafraAtlasViewProps {
  atlas: AtlasDataset;
  selectedSiteId: string;
  onLoadSiteInForecast: (site: AtlasSite) => void;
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
  const [monthIdx, setMonthIdx] = useState<number>(0); // 0 = Annual Avg, 1..12 = Month
  const [inspectedId, setInspectedId] = useState<string>(selectedSiteId);
  const isAr = lang === "ar";

  const inspectedSite = useMemo(
    () => atlas.sites.find((s) => s.id === inspectedId) ?? atlas.sites[0],
    [atlas.sites, inspectedId]
  );

  const getSiteMetric = (site: AtlasSite) => {
    if (monthIdx === 0) {
      return {
        dailyLiters: site.annualAvgDailyLiters,
        eff: site.annualAvgLitersPerKwh,
        rh: site.annualMeanRhPct,
        eligHrs: site.annualEligibleHoursPerDay,
      };
    }
    const m = site.monthly[monthIdx - 1];
    return {
      dailyLiters: m.avgDailyLiters,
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
  }, [atlas.sites, monthIdx]);

  const maxInspectedMonthL = Math.max(
    180,
    ...inspectedSite.monthly.map((m) => m.avgDailyLiters)
  );

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header + Month Slider */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-[#111827]">
            {isAr
              ? "أطلس الظفرة لملاءمة حصاد المياه الجوية (بيانات 2025 الحقيقية — 20 موقعاً)"
              : "Al Dhafra Atmospheric Water Suitability Atlas (Real 2025 ERA5 — 20 Sites)"}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {atlas.referenceModel} • {atlas.dataSource}
          </p>
        </div>

        <div className="w-full md:w-72">
          <div className="flex justify-between text-xs font-semibold mb-1">
            <span className="text-gray-600">{isAr ? "الشهر:" : "Season / Month:"}</span>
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

      {/* Map + Selected Town Seasonal Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E3DC] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gray-800">
              {isAr ? "انقر على أي مدينة لعرض منحنى أدائها السنوي" : "Click any Al Dhafra settlement to inspect"}
            </span>
            <div className="flex items-center gap-3 text-[11px] text-gray-600">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] inline-block" /> ≥140 L/d
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] inline-block" /> 100–139
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block" /> 65–99
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF] inline-block" /> &lt;65
              </span>
            </div>
          </div>

          <svg viewBox="0 0 780 340" className="w-full h-[320px] block bg-[#F5F2EB]">
            {/* Arabian Gulf Coastal Shading */}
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

            {/* Coordinate Grid */}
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

            {/* Site Circles */}
            {atlas.sites.map((site) => {
              const pt = project(site.lat, site.lon);
              const { dailyLiters } = getSiteMetric(site);
              const col = yieldColor(dailyLiters);
              const r = Math.max(5.5, Math.min(13, 4 + dailyLiters / 20));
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

        {/* Selected Town 12-Month Breakdown */}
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

            <div className="grid grid-cols-3 gap-2.5 mt-3 tabular-nums">
              <div className="p-2.5 rounded-lg bg-[#F8F7F4] border border-[#EFECE6]">
                <span className="text-[10.5px] text-gray-500 block">
                  {isAr ? "متوسط يومي" : "Annual Avg"}
                </span>
                <span className="font-mono text-sm font-bold text-[#111827]">
                  {inspectedSite.annualAvgDailyLiters} L/d
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8F7F4] border border-[#EFECE6]">
                <span className="text-[10.5px] text-gray-500 block">
                  {isAr ? "كفاءة الطاقة" : "Mean Efficiency"}
                </span>
                <span className="font-mono text-sm font-bold text-[#0F766E]">
                  {inspectedSite.annualAvgLitersPerKwh} L/kWh
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8F7F4] border border-[#EFECE6]">
                <span className="text-[10.5px] text-gray-500 block">
                  {isAr ? "إجمالي سنوي" : "Annual Total"}
                </span>
                <span className="font-mono text-sm font-bold text-[#0369A1]">
                  {(inspectedSite.annualTotalLitersGenM1 / 1000).toFixed(1)}k L
                </span>
              </div>
            </div>

            {/* 12-Month Bar Chart */}
            <div className="mt-4">
              <span className="text-xs font-semibold text-gray-700 block mb-2">
                {isAr
                  ? "الإنتاج الشهري الحقيقي لعام 2025 (GEN-M1 لتر/يوم)"
                  : "2025 Monthly GEN-M1 Yield Profile (L/day)"}
              </span>
              <div className="flex items-end gap-1.5 h-32 pt-3 px-2 bg-[#FAF9F6] border border-[#EFECE6] rounded-lg">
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
            onClick={() => onLoadSiteInForecast(inspectedSite)}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-semibold transition"
          >
            <MapPin className="w-4 h-4" />
            {isAr
              ? `فتح توقعات الـ 48 ساعة الحية لـ ${inspectedSite.nameAr}`
              : `Open Live 48h Forecast for ${inspectedSite.nameEn}`}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 20-Location Ranked Table */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E3DC] bg-[#FAF9F6] flex justify-between items-center text-xs">
          <span className="font-semibold text-[#111827]">
            {isAr
              ? `ترتيب جميع مدن ومواقع الظفرة (${MONTH_NAMES_AR[monthIdx]})`
              : `All 20 Al Dhafra Sites Ranked (${MONTH_NAMES_EN[monthIdx]})`}
          </span>
          <span className="text-gray-500">
            {isAr ? "البيانات: ERA5 2025 (٨,٧٦٠ ساعة/موقع)" : "Basis: 2025 ERA5 Hourly (8,760h/site)"}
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
                  {isAr ? "الإنتاج اليومي" : "Daily Yield (L/d)"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "كفاءة الطاقة" : "Efficiency (L/kWh)"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "متوسط الرطوبة" : "Mean RH"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "ساعات صالحة/يوم" : "Eligible hrs/d"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "توقعات حية" : "Live Forecast"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {sortedSites.map((s, idx) => {
                const m = getSiteMetric(s);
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
                    <td className="py-2.5 px-4 text-end font-mono text-[#0369A1]">{m.rh}%</td>
                    <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                      {m.eligHrs} h
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onLoadSiteInForecast(s);
                        }}
                        className="text-[#0F766E] font-medium hover:underline"
                      >
                        {isAr ? "عرض ←" : "Forecast →"}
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
