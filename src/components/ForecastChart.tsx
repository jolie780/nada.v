"use client";

import React, { useState } from "react";
import type { AwgModelSpec } from "@/lib/awgModels";
import type { ScheduledHour } from "@/lib/scheduler";

interface ForecastChartProps {
  hours: ScheduledHour[];
  model: AwgModelSpec;
  pm10Threshold: number;
  lang: "en" | "ar";
}

export default function ForecastChart({
  hours,
  model,
  pm10Threshold,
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
  const H = 295;
  const padL = 48;
  const padR = 46;
  const padT = 22;
  const padB = 40;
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

  const rhLine = hours
    .map((h, i) => `${mapX(i).toFixed(1)},${mapYRh(h.rhPct).toFixed(1)}`)
    .join(" ");
  const pmLine = hours
    .map((h, i) => `${mapX(i).toFixed(1)},${mapYPm10(h.pm10).toFixed(1)}`)
    .join(" ");

  const hovered = hoveredIdx !== null ? hours[hoveredIdx] : null;

  const statusLabel = (s: ScheduledHour["status"]) => {
    if (s === "SCHEDULED_ON") return isAr ? "مجدول للتشغيل" : "Scheduled ON";
    if (s === "STANDBY_ECON") return isAr ? "انتظار لتوفير الطاقة" : "Standby (Saved Energy)";
    if (s === "DUST_LOCKOUT") return isAr ? "إغلاق حماية الغبار" : "Dust Lockout";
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
      {/* Chart Legend */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-gray-600"
      >
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0F766E] inline-block" />
            {isAr ? "ساعة تشغيل مجدولة (L/h)" : "Scheduled Harvest (L/h)"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#CBD5E1] inline-block" />
            {isAr ? "متاح ولكن موفر للطاقة" : "Eligible Standby"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#D97706] inline-block" />
            {isAr ? `حماية غبار (PM₁₀ ≥ ${pm10Threshold})` : `Dust Lockout (PM₁₀ ≥ ${pm10Threshold})`}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-[2px] bg-[#0369A1] inline-block" />
            {isAr ? "الرطوبة النسبية (%)" : "Relative Humidity (%)"}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0 border-t-2 border-dashed border-[#B45309] inline-block" />
            {isAr ? "غبار PM₁₀ (µg/m³)" : "PM₁₀ Dust (µg/m³)"}
          </span>
        </div>
        <span className="text-[11px] text-gray-500">
          {isAr ? "مرر المؤشر على أي ساعة للتفاصيل" : "Hover any hour for exact thermodynamics"}
        </span>
      </div>

      {/* Responsive SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full min-w-[640px] h-[270px] block select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal Gridlines & Left/Right Axes */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const literTick = (yMaxL * frac).toFixed(frac === 0 ? 0 : 1);
            const rhTick = Math.round(frac * 100);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#EFECE6"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {literTick}L
                </text>
                <text
                  x={W - padR + 8}
                  y={y + 3.5}
                  textAnchor="start"
                  fill="#0369A1"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {rhTick}%
                </text>
              </g>
            );
          })}

          {/* Day 1 / Day 2 Midnight Divider */}
          {hours.length > 24 && (
            <g>
              <line
                x1={padL + 24 * colW}
                y1={padT}
                x2={padL + 24 * colW}
                y2={padT + plotH}
                stroke="#9CA3AF"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <text
                x={padL + 8}
                y={padT + 12}
                fill="#4B5563"
                fontSize="10.5"
                fontWeight="600"
              >
                {hours[0]?.time.slice(0, 10)} (Day 1)
              </text>
              <text
                x={padL + 24 * colW + 8}
                y={padT + 12}
                fill="#4B5563"
                fontSize="10.5"
                fontWeight="600"
              >
                {hours[24]?.time.slice(0, 10)} (Day 2)
              </text>
            </g>
          )}

          {/* PM10 Dust Lockout Threshold Reference Line */}
          <line
            x1={padL}
            y1={mapYPm10(pm10Threshold)}
            x2={W - padR}
            y2={mapYPm10(pm10Threshold)}
            stroke="#D97706"
            strokeWidth="1"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />

          {/* Hourly Decision Bars */}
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
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={cx - colW / 2}
                    y={padT}
                    width={colW}
                    height={plotH}
                    fill="#111827"
                    fillOpacity="0.05"
                  />
                )}
                <rect
                  x={cx - barW / 2}
                  y={yTop}
                  width={barW}
                  height={barH}
                  rx="2"
                  fill={fill}
                  fillOpacity={
                    h.status === "SCHEDULED_ON"
                      ? 0.92
                      : h.status === "DUST_LOCKOUT"
                      ? 0.72
                      : 0.75
                  }
                  stroke={isHovered ? "#111827" : "none"}
                  strokeWidth="1.2"
                />
                {/* X-axis tick every 6 hours */}
                {i % 6 === 0 && (
                  <text
                    x={cx}
                    y={padT + plotH + 16}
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

          {/* RH% Curve */}
          <polyline
            fill="none"
            stroke="#0369A1"
            strokeWidth="2"
            points={rhLine}
            pointerEvents="none"
          />

          {/* PM10 Curve */}
          <polyline
            fill="none"
            stroke="#B45309"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            points={pmLine}
            pointerEvents="none"
          />
        </svg>
      </div>

      {/* Exact Thermodynamic Inspection Strip */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="mt-2 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC] px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums"
      >
        {hovered ? (
          <>
            <div className="flex items-center gap-2 font-medium text-[#111827]">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: statusColorHex(hovered.status) }}
              />
              <span className="font-mono">{hovered.time.replace("T", " ")}</span>
              <span className="text-gray-400">•</span>
              <span>{statusLabel(hovered.status)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11.5px] text-gray-700">
              <span>T: {hovered.tempC}°C</span>
              <span>RH: {hovered.rhPct}%</span>
              <span>Td: {hovered.dewPointC}°C</span>
              <span>PM₁₀: {hovered.pm10} µg/m³</span>
              <span className="font-semibold text-[#0F766E]">
                Yield: {hovered.status === "SCHEDULED_ON" ? hovered.harvestedLiters : hovered.potentialLiters} L/h
              </span>
              <span>
                ({hovered.litersPerKwh > 0 ? `${hovered.litersPerKwh} L/kWh` : "0 L/kWh"})
              </span>
            </div>
          </>
        ) : (
          <span className="text-gray-500">
            {isAr
              ? "حرك المؤشر فوق أي عمود لمشاهدة درجة الحرارة، الرطوبة، نقطة الندى، الغبار، والإنتاج بالساعة."
              : "Move cursor over any hourly bar to inspect Temperature, RH%, Dew Point, PM₁₀ Dust, L/h yield, and L/kWh efficiency."}
          </span>
        )}
      </div>
    </div>
  );
}
