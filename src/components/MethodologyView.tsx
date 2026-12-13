"use client";

import React from "react";
import { MA_HAWA_MODELS } from "@/lib/awgModels";
import type { AtlasDataset } from "@/lib/types";

interface MethodologyViewProps {
  atlas: AtlasDataset;
  lang: "en" | "ar";
}

export default function MethodologyView({ atlas, lang }: MethodologyViewProps) {
  const isAr = lang === "ar";

  const featuredIds = ["dalma", "al-mirfa", "ruwais", "madinat-zayed", "mezairaa", "qasr-al-sarab"];
  const featuredSites = atlas.sites.filter((s) => featuredIds.includes(s.id));

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-sm">
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-bold text-[#111827]">
          {isAr
            ? "التحقق التاريخي، حدود الدقة (±١٥٪)، والمنهجية العلمية"
            : "365-Day Backtest Validation, Model Uncertainty (±15%) & Licensing"}
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {isAr
            ? "يعرض هذا القسم بشكل شفاف حدود النموذج الفيزيائي، نتائج الاختبار المرجعي لعام ٢٠٢٥ عبر ٣٦٥ يوماً، وخطة الانتقال من البيانات المفتوحة غير التجارية إلى التشغيل البلدي والربط الآلي."
            : "NADA separates verified open inputs from thermodynamic modeling assumptions, explicitly discloses a ±15% uncalibrated yield band, and validates scheduling accuracy across 365 days of 2025 Al Dhafra ERA5 weather."}
        </p>
      </div>

      {/* 1. 365-Day Backtest Table */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "١. اختبار ٣٦٥ يوماً (بيانات ٢٠٢٥ عند طاقة متساوية ٢٠ ك.و.س/يوم)"
              : "1. 365-Day 2025 Forecast Backtest (GEN-M1 @ Equal 20 kWh/day)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">{atlas.backtestAssumptions}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">Al Dhafra Site</th>
                <th className="py-2.5 px-4 text-end font-medium">Perfect Oracle (L/yr)</th>
                <th className="py-2.5 px-4 text-end font-medium">NADA Forecast (L/yr)</th>
                <th className="py-2.5 px-4 text-end font-medium">Naive Daytime (L/yr)</th>
                <th className="py-2.5 px-4 text-end font-medium">Oracle Capture</th>
                <th className="py-2.5 px-4 text-end font-medium">Equal-kWh Gain</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {featuredSites.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">{s.nameEn}</td>
                  <td className="py-2.5 px-4 text-end font-mono">{s.backtest.oracleAnnualLiters.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-end font-mono text-[#0F766E] font-semibold">
                    {s.backtest.nadaForecastAnnualLiters.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                    {s.backtest.naiveDaytimeAnnualLiters.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-end font-mono font-semibold">{s.backtest.oracleCapturePct}%</td>
                  <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                    +{s.backtest.gainVsNaiveEqualEnergyPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Smooth Ramp Thermodynamics & Uncertainty Disclosure */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 sm:p-6 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">
          {isAr ? "٢. الديناميكا الحرارية وهامش الخطأ (±١٥٪)" : "2. ASHRAE Thermodynamics, Smooth Cutoff Ramp & ±15% Uncertainty"}
        </h3>
        <div className="bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-4 font-mono text-xs text-gray-800 space-y-1.5 overflow-x-auto">
          <div>ΔW = W(T, RH, P_elev) − W_sat(T_coil = 2.5°C)   |   L/h = rated · (ΔW / ΔW_ref) · ramp(T, RH)</div>
          <div>ramp(T, RH) = min(1, 0.55 + 0.45·(T − T_min)/3) · min(1, 0.60 + 0.40·(RH − RH_min)/5)</div>
          <div>SEC(T, RH) = 0.20 kWh/L · ((Δh/ΔW) / (Δh_ref/ΔW_ref)) / (0.85 + 0.15·ramp)</div>
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">
          {isAr
            ? "تمت معايرة المعادلات على نقطة المرجع المنشورة لماء الهوا (5 L/kWh عند 30°C و 80% رطوبة)، ونُفصح صراحةً عن نطاق عدم يقين ±15% لحين المعايرة الميدانية مع منحنيات الغرفة المناخية لجهاز GEN-M1."
            : "Calibrated to Ma Hawa's published 5 L/kWh reference point (30°C, 80% RH) with smooth low-load derating near unit cutoffs. Because coil bypass factor and defrost duty vary by chassis, NADA reports an explicit ±15% yield uncertainty band until calibrated against Ma Hawa psychrometric chamber curves."}
        </p>
      </div>

      {/* 3. Ma Hawa Specs */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">3. Published Ma Hawa AWG Specifications</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">Model</th>
                <th className="py-2.5 px-4 text-start font-medium">Tier</th>
                <th className="py-2.5 px-4 text-end font-medium">Rated Max</th>
                <th className="py-2.5 px-4 text-end font-medium">Cutoff (T / RH)</th>
                <th className="py-2.5 px-4 text-end font-medium">Optimal Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {MA_HAWA_MODELS.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">{m.name}</td>
                  <td className="py-2.5 px-4 text-gray-600">{isAr ? m.tierAr : m.tierEn}</td>
                  <td className="py-2.5 px-4 text-end font-mono">{m.ratedLitersPerDay.toLocaleString()} L/day</td>
                  <td className="py-2.5 px-4 text-end font-mono">≥ {m.minTempC}°C / ≥ {m.minRhPct}%</td>
                  <td className="py-2.5 px-4 text-end font-mono text-[#0F766E]">
                    5.0 L/kWh (0.20 kWh/L)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Honest Track 1 Scope, Control Loop & Commercial Licensing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            4. Honest Track 1 Scope &amp; Control Architecture
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              <strong>What NADA directly achieves:</strong> Cuts wasted energy on off-grid solar/battery AWGs (+7–12% more water per kWh inland), prevents avoidable pre-filter dust wear via CAMS PM₁₀ lockouts, and identifies viable deployment sites.
            </li>
            <li>
              <strong>Indirect pollution impact:</strong> Guides farms &amp; communities toward viable AWG deployment that displaces bottled water and brackish RO abstraction—without overclaiming direct pollution elimination.
            </li>
            <li>
              <strong>Automated Control Loop:</strong> Built-in <code className="font-mono">GET /api/schedule</code> JSON endpoint lets low-cost Shelly/Tuya Wi-Fi relays or Modbus PLCs automate switching with zero manual effort.
            </li>
          </ul>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            5. Data Limitations &amp; Production Licensing Path
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              <strong>Spatial Resolution:</strong> ERA5 (~25 km) and CAMS (~40 km) smooth micro-coastline humidity and localized road dust plumes; field validation with local weather stations / Ma Hawa telemetry is recommended for final commissioning.
            </li>
            <li>
              <strong>Open-Meteo Free Tier Notice:</strong> Used strictly for non-commercial hackathon prototyping under CC-BY 4.0.
            </li>
            <li>
              <strong>Deployment Path:</strong> Commercial municipal rollout upgrades cleanly to an Open-Meteo Commercial API license or UAE National Center of Meteorology (NCM) live station feed.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
