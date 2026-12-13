"use client";

import React from "react";
import { MA_HAWA_MODELS } from "@/lib/awgModels";

interface MethodologyViewProps {
  lang: "en" | "ar";
}

export default function MethodologyView({ lang }: MethodologyViewProps) {
  const isAr = lang === "ar";

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-sm">
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 sm:p-6 space-y-2">
        <h2 className="text-lg font-bold text-[#111827]">
          {isAr
            ? "المنهجية العلمية، مصادر البيانات المفتوحة، ومواصفات أجهزة ماء الهوا"
            : "Scientific Methodology, Published Specs & Open-Data Provenance"}
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {isAr
            ? "يعتمد تطبيق ندى (NADA) بالكامل على معادلات الديناميكا الحرارية القياسية للهواء الرطب (ASHRAE)، وبيانات الأرصاد وجودة الهواء المفتوحة، والمواصفات المنشورة لمولدات المياه الجوية — بدون أي افتراضات مخفية أو أرقام مصطنعة."
            : "Every figure in NADA is computed transparently from live Open-Meteo / CAMS feeds, 2025 ERA5 historical reanalysis, standard ASHRAE moist-air psychrometrics, and published Ma Hawa manufacturer operating cutoffs."}
        </p>
      </div>

      {/* 1. ASHRAE Thermodynamics */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 sm:p-6 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">
          {isAr ? "١. معادلات الديناميكا الحرارية لتكثيف الرطوبة" : "1. Moist-Air Condensation & Energy Model (ASHRAE / Magnus-Tetens)"}
        </h3>
        <div className="bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-4 font-mono text-xs text-gray-800 space-y-1.5 overflow-x-auto">
          <div>P(z) = 101.325 · (1 − 2.25577×10⁻⁵ · z)^5.25588   [kPa from Copernicus GLO-30 elevation z]</div>
          <div>e_s(T) = 0.61078 · exp(17.2694 · T / (T + 237.3))  [Saturation vapor pressure, kPa]</div>
          <div>W = 0.621945 · e / (P − e)                           [Humidity ratio, kg_water / kg_dry_air]</div>
          <div>h(T, W) = 1.006·T + W·(2501.0 + 1.86·T)             [Moist-air enthalpy, kJ / kg_dry_air]</div>
          <div>L/h = rated_L_h · (ΔW / ΔW_ref)                      [ΔW = W_ambient − W_sat(T_coil = 2.5°C)]</div>
          <div>SEC = 0.20 kWh/L · (Δh / ΔW) / (Δh_ref / ΔW_ref)    [Specific Energy calibrated to 5 L/kWh @ 30°C, 80% RH]</div>
        </div>
        <p className="text-xs text-gray-600">
          {isAr
            ? "في ساعات الظهيرة الحارة والجافة، ترتفع نسبة الحرارة المحسوسة إلى الكامنة (Δh / ΔW) فتزداد الطاقة المطلوبة لكل لتر، بينما تنخفض بشكل كبير في الساعات الليلية والفجرية الرطبة."
            : "Because sensible cooling rises steeply relative to latent moisture on hot, dry afternoons, specific energy consumption (kWh/L) is much higher midday than during humid coastal evenings or Liwa pre-dawn hours."}
        </p>
      </div>

      {/* 2. Ma Hawa Published Specifications */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٢. المواصفات المنشورة لوحدات ماء الهوا (Baynunah / Ma Hawa)" : "2. Published Ma Hawa AWG Unit Specifications"}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">Model</th>
                <th className="py-2.5 px-4 text-start font-medium">Deployment Tier</th>
                <th className="py-2.5 px-4 text-end font-medium">Rated Max Capacity</th>
                <th className="py-2.5 px-4 text-end font-medium">Min Cutoff (T / RH)</th>
                <th className="py-2.5 px-4 text-end font-medium">Rated Optimal Yield</th>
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
                    {(1 / m.ratedSecKwhPerL).toFixed(1)} L/kWh ({m.ratedSecKwhPerL.toFixed(2)} kWh/L)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Dust Lockout & Scheduling Algorithm + Cited Conversions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٣. خوارزمية الجدولة المثلى وحماية الغبار" : "3. Optimal Knapsack Scheduler & Dust Interlock"}
          </h3>
          <p className="text-xs text-gray-600 leading-relaxed">
            {isAr
              ? "لكل يوم (٢٤ ساعة)، يستبعد المحرك أولاً الساعات التي تتجاوز فيها جسيمات PM₁₀ الحد المحدد، والساعات الأدنى من حدود تشغيل الجهاز أو نقطة الندى. ثم يرتب الساعات الصالحة تنازلياً حسب الكفاءة (لتر/كيلوواط ساعة) ويملأ ميزانية الطاقة اليومية."
              : "For each 24-hour window, NADA first filters out hours exceeding the CAMS PM₁₀ dust threshold and hours below the unit's temperature, RH, or coil dew-point threshold. Remaining eligible hours are ranked in descending order of L/kWh and allocated up to the user's daily kWh budget — guaranteeing the mathematically maximum water per kWh."}
          </p>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٤. معاملات التحويل المعتمدة" : "4. Cited Impact Conversion Factors & Sources"}
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside">
            <li>Electricity Tariff Reference: AED 0.294 / kWh (Abu Dhabi Distribution Co. standard tier)</li>
            <li>UAE Grid Emission Factor: 0.404 kg CO₂e / kWh (EWEC / MOCCAE published factor)</li>
            <li>Plastic Displacement: 1 × 500 mL PET bottle per 0.5 L harvested</li>
            <li>Optional Farm BWRO Comparison: 55% permeate recovery (each 1 L fresh water avoids 1.82 L brackish well abstraction &amp; 0.82 L reject brine)</li>
            <li>Weather, Elevation &amp; Air Quality: Open-Meteo Forecast, ERA5 Archive (2025), Copernicus GLO-30 &amp; CAMS (CC-BY 4.0)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
