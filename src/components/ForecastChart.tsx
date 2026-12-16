"use client";

import React, { useState } from "react";
import type { AwgModelSpec } from "@/lib/awgModels";
import type { ScheduledHour } from "@/lib/scheduler";

interface ForecastChartProps {
  hours: ScheduledHour[];
  model: AwgModelSpec;
  pm10Threshold: number;
  showSolarOverlay: boolean;
  lang: "en" | "ar";
}

export default function ForecastChart({
  hours,
  model,
  pm10Threshold,
  showSolarOverlay,
  lang,
}: ForecastChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const isAr = lang === "ar";

  if (hours.length === 0) {
    return (
      <div className="h-[280px] flex items-center justify-center text-sm text-gray-500">
        {isAr ? "لا توجد بيانات توقعات متاحة" : "No forecast hours available"}
      </div>
    );
  }

  const W = 940;
  const H = 305;
  const padL = 48;
  const padR = 46;
  const padT = 26;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxBarLiters = Math.max(
    model.ratedLitersPerDay / 24,
    ...hours.map((h) => h.potentialLiters),
    1
  );
  const yMaxL = maxBarLiters * 1.18;
  const colW = plotW / hours.length;
  const barW = Math.max(5, colW * 0.68);

  const mapX = (idx: number) => padL + (idx + 0.5) * colW;
  const mapYLiters = (liters: number) =>
    padT + plotH - (Math.min(yMaxL, Math.max(0, liters)) / yMaxL) * plotH;
  const mapYRh = (rh: number) =>
    padT + plotH - (Math.min(100, Math.max(0, rh)) / 100) * plotH;
  const pmScaleMax = Math.max(200, pm10Threshold * 1.4, ...hours.map((h) => h.pm10));
  const mapYPm10 = (pm: number) =>
    padT + plotH - (Math.min(pmScaleMax, Math.max(0, pm)) / pmScaleMax) * plotH;
  const mapYSolar = (wm2: number) =>
    padT + plotH - (Math.min(1100, Math.max(0, wm2)) / 1100) * plotH;

  const rhLine = hours
    .map((h, i) => `${mapX(i).toFixed(1)},${mapYRh(h.rhPct).toFixed(1)}`)
    .join(" ");
  const pmLine = hours
    .map((h, i) => `${mapX(i).toFixed(1)},${mapYPm10(h.pm10).toFixed(1)}`)
    .join(" ");
  const solarLine = hours
    .map((h, i) => `${mapX(i).toFixed(1)},${mapYSolar(h.solarWm2).toFixed(1)}`)
    .join(" ");
  const solarArea = `${mapX(0).toFixed(1)},${padT + plotH} ${solarLine} ${mapX(
    hours.length - 1
  ).toFixed(1)},${padT + plotH}`;

  // Identify nocturnal dew spans (hours 22..23 and 00..06)
  const nightBands: Array<{ startIdx: number; endIdx: number }> = [];
  let bandStart: number | null = null;
  hours.forEach((h, i) => {
    const hr = parseInt(h.time.slice(11, 13), 10);
    const isNight = hr >= 22 || hr <= 6;
    if (isNight && bandStart === null) bandStart = i;
    if (!isNight && bandStart !== null) {
      nightBands.push({ startIdx: bandStart, endIdx: i - 1 });
      bandStart = null;
    }
  });
  if (bandStart !== null) {
    nightBands.push({ startIdx: bandStart, endIdx: hours.length - 1 });
  }

  const hovered = hoveredIdx !== null ? hours[hoveredIdx] : null;

  const statusLabel = (s: ScheduledHour["status"]) => {
    if (s === "SCHEDULED_ON") return isAr ? "مجدول للتشغيل" : "Scheduled ON";
    if (s === "STANDBY_ECON") return isAr ? "انتظار لتوفير الطاقة" : "Standby (Higher L/kWh Preferred)";
    if (s === "DUST_LOCKOUT") return isAr ? "إغلاق لحماية الفلاتر" : "Dust Lockout (Filter Guard)";
    return isAr ? "أقل من حد التشغيل" : "Below Operating Cutoff";
  };

  const statusColorHex = (s: ScheduledHour["status"]) => {
    if (s === "SCHEDULED_ON") return "#0F766E";
    if (s === "STANDBY_ECON") return "#CBD5E1";
    if (s === "DUST_LOCKOUT") return "#D97706";
    return "#E5E7EB";
  };

  return (
    <div className="relative">
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-gray-600"
      >
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0F766E] inline-block" />
            {isAr ? "تشغيل مجدول (L/h)" : "Scheduled ON (L/h)"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#CBD5E1] inline-block" />
            {isAr ? "انتظار" : "Standby"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#D97706] inline-block" />
            {isAr ? `حماية غبار (PM₁₀ ≥ ${pm10Threshold})` : `Dust Lockout (≥ ${pm10Threshold})`}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-teal-900/10 border border-teal-700/20 inline-block" />
            {isAr ? "فترة الندى الليلية (٢٢–٠٦)" : "Night Dew Window (22–06h)"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-[2px] bg-[#0369A1] inline-block" />
            {isAr ? "الرطوبة (%)" : "RH (%)"}
          </span>
          {showSolarOverlay && (
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-[2px] bg-[#CA8A04] inline-block" />
              {isAr ? "الإشعاع الشمسي (W/m²)" : "Solar Peak (W/m²)"}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0 border-t-2 border-dashed border-[#B45309] inline-block" />
            PM₁₀
          </span>
        </div>
        <span className="text-[11px] text-gray-500">
          {isAr ? "مرر أو انقر على أي ساعة للتفاصيل" : "Hover or tap any hour for live telemetry"}
        </span>
      </div>

      <div className="sm:hidden text-[10.5px] text-gray-500 mb-1.5">
        {isAr ? "اسحب الرسم ↔ • انقر أي عمود للتفاصيل" : "Swipe chart ↔ • Tap any bar for telemetry"}
      </div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full min-w-[640px] h-[245px] sm:h-[285px] block select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="nadaSolarFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FACC15" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FACC15" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Nocturnal Dew Shading Bands */}
          {nightBands.map((b, idx) => {
            const x1 = padL + b.startIdx * colW;
            const width = (b.endIdx - b.startIdx + 1) * colW;
            return (
              <g key={`night-${idx}`}>
                <rect
                  x={x1}
                  y={padT}
                  width={width}
                  height={plotH}
                  fill="#0F766E"
                  fillOpacity="0.055"
                />
                {width > 40 && (
                  <text
                    x={x1 + width / 2}
                    y={padT + plotH - 6}
                    textAnchor="middle"
                    fill="#0F766E"
                    fillOpacity="0.55"
                    fontSize="8.5"
                    fontWeight="600"
                    letterSpacing="0.8"
                  >
                    NIGHT DEW
                  </text>
                )}
              </g>
            );
          })}

          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const literTick = (yMaxL * frac).toFixed(frac === 0 ? 0 : 1);
            const rhTick = Math.round(frac * 100);
            return (
              <g key={frac}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#EAE7DF" strokeWidth="1" />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" fill="#6B7280" fontSize="10" fontFamily="monospace">
                  {literTick}L
                </text>
                <text x={W - padR + 8} y={y + 3.5} textAnchor="start" fill="#0369A1" fontSize="10" fontFamily="monospace">
                  {rhTick}%
                </text>
              </g>
            );
          })}

          {showSolarOverlay && (
            <>
              <polygon points={solarArea} fill="url(#nadaSolarFill)" pointerEvents="none" />
              <polyline
                fill="none"
                stroke="#CA8A04"
                strokeWidth="1.6"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={solarLine}
                pointerEvents="none"
              />
            </>
          )}

          {hours.length > 24 && (
            <g>
              <line
                x1={padL + 24 * colW}
                y1={padT}
                x2={padL + 24 * colW}
                y2={padT + plotH}
                stroke="#9CA3AF"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text x={padL + 8} y={padT + 12} fill="#374151" fontSize="10.5" fontWeight="700">
                {hours[0]?.time.slice(0, 10)} (Day 1)
              </text>
              <text x={padL + 24 * colW + 8} y={padT + 12} fill="#374151" fontSize="10.5" fontWeight="700">
                {hours[24]?.time.slice(0, 10)} (Day 2)
              </text>
            </g>
          )}

          <line
            x1={padL}
            y1={mapYPm10(pm10Threshold)}
            x2={W - padR}
            y2={mapYPm10(pm10Threshold)}
            stroke="#D97706"
            strokeWidth="1.1"
            strokeOpacity="0.5"
            strokeDasharray="3 3"
          />

          {hours.map((h, i) => {
            const cx = mapX(i);
            const displayLiters =
              h.status === "SCHEDULED_ON"
                ? h.harvestedLiters
                : h.eligible
                ? h.potentialLiters
                : yMaxL * 0.04;
            const yTop = mapYLiters(displayLiters);
            const barH = Math.max(3, padT + plotH - yTop);
            const fill = statusColorHex(h.status);
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={h.time}
                onMouseEnter={() => setHoveredIdx(i)}
                onClick={() => setHoveredIdx((prev) => (prev === i ? null : i))}
                className="cursor-pointer"
              >
                {isHovered && (
                  <>
                    <rect
                      x={cx - colW / 2}
                      y={padT}
                      width={colW}
                      height={plotH}
                      fill="#0C2D2B"
                      fillOpacity="0.06"
                    />
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={padT + plotH}
                      stroke="#0C2D2B"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  </>
                )}
                <rect
                  x={cx - barW / 2}
                  y={yTop}
                  width={barW}
                  height={barH}
                  rx="2.5"
                  fill={fill}
                  fillOpacity={h.status === "SCHEDULED_ON" ? 0.94 : 0.7}
                  stroke={isHovered ? "#0C2D2B" : "none"}
                  strokeWidth="1.4"
                />
                {i % 6 === 0 && (
                  <text
                    x={cx}
                    y={padT + plotH + 17}
                    textAnchor="middle"
                    fill="#6B7280"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {h.time.slice(11, 16)}
                  </text>
                )}
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#0369A1"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={rhLine}
            pointerEvents="none"
          />
          <polyline
            fill="none"
            stroke="#B45309"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            points={pmLine}
            pointerEvents="none"
          />
        </svg>
      </div>

      <div
        dir={isAr ? "rtl" : "ltr"}
        className={`mt-2.5 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums transition-colors ${
          hovered
            ? "bg-[#0C2D2B] text-white border border-[#164945]"
            : "bg-[#FAF9F6] text-gray-600 border border-[#E5E3DC]"
        }`}
      >
        {hovered ? (
          <>
            <div className="flex items-center gap-2 font-semibold">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block ring-2 ring-white/40"
                style={{ backgroundColor: statusColorHex(hovered.status) }}
              />
              <span className="font-mono text-[#D4B483]">{hovered.time.replace("T", " ")}</span>
              <span className="opacity-50">•</span>
              <span>{statusLabel(hovered.status)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3.5 font-mono text-[11.5px] text-teal-50">
              <span>T {hovered.tempC}°C</span>
              <span>RH {hovered.rhPct}%</span>
              <span>Td {hovered.dewPointC}°C</span>
              <span>Solar {hovered.solarWm2} W/m²</span>
              <span>PM₁₀ {hovered.pm10} µg/m³</span>
              <span className="font-bold text-[#5EEAD4]">
                {hovered.status === "SCHEDULED_ON" ? hovered.harvestedLiters : hovered.potentialLiters} L/h ({hovered.litersPerKwh} L/kWh)
              </span>
            </div>
          </>
        ) : (
          <span>
            {isAr
              ? "مرر أو انقر فوق أي ساعة لمعاينة التناقض بين ذروة الشمس ظهراً وذروة الرطوبة ليلاً."
              : "Hover or tap any hour bar to inspect solar irradiance, humidity, PM₁₀ dust level, and modeled water efficiency."}
          </span>
        )}
      </div>
    </div>
  );
}
