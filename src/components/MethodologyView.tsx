"use client";

import React from "react";
import { MA_HAWA_MODELS } from "@/lib/awgModels";
import { WATER_BENCHMARKS_AED_PER_L, computeSensitivityMatrix } from "@/lib/economics";
import { estimateHourlyAwgPerformance } from "@/lib/psychrometrics";
import type { AtlasDataset } from "@/lib/types";

interface MethodologyViewProps {
  atlas: AtlasDataset;
  lang: "en" | "ar";
}

export default function MethodologyView({ atlas, lang }: MethodologyViewProps) {
  const isAr = lang === "ar";

  const featuredIds = ["dalma", "al-mirfa", "ruwais", "madinat-zayed", "mezairaa", "qasr-al-sarab"];
  const featuredSites = atlas.sites.filter((s) => featuredIds.includes(s.id));
  const hf = atlas.archivedForecastBacktest;
  const sensitivityRows = computeSensitivityMatrix(atlas.sites, 1.0);

  const siteLcows = atlas.sites
    .map((s) => s.offGridAnnual8760?.annualOffGridLcowAedPerL)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const minOffGridLcow = siteLcows.length ? Math.min(...siteLcows).toFixed(2) : "0.58";
  const maxOffGridLcow = siteLcows.length ? Math.max(...siteLcows).toFixed(2) : "1.03";

  const gridLcows = atlas.sites
    .map((s) => s.offGridAnnual8760?.annualGridLcowAedPerL)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const minGridLcow = gridLcows.length ? Math.min(...gridLcows).toFixed(2) : "0.20";
  const maxGridLcow = gridLcows.length ? Math.max(...gridLcows).toFixed(2) : "0.56";

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-sm">
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-2 border-t-2 border-t-[#0C2D2B]">
        <h2 className="text-lg font-bold text-[#111827]">
          {isAr
            ? "التحقق التاريخي، تحليل الحساسية، والمقارنة الاقتصادية الكاملة (٨,٧٦٠ ساعة)"
            : "Truth-Scored Backtest, 8,760h Counterfactuals, Sensitivity & Honest Benchmarks"}
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {isAr
            ? "يفصح ندى بشفافية عن تقييم التوقعات الجوية قبل ٢٤ ساعة مقابل حقائق ERA5، ومقارنة البطاريات مع وحدات شمسية إضافية متساوية التكلفة، وحساسية الأسعار والكفاءة، وحدود التنافسية مع عبوات ٥ جالون."
            : "NADA tests 24h-ahead archived NWP forecasts strictly against ERA5 truth, compares battery storage against multi-unit PV-only at equal AED CAPEX, stress-tests 0.20–0.40 kWh/L assumptions, and benchmarks against 5-gallon UAE dispenser delivery."}
        </p>
      </div>

      {/* 0. Truth-Scored 24h-Ahead Archived Forecast Backtest */}
      {hf && (
        <div className="bg-teal-50/50 border border-teal-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F766E]">
              {isAr
                ? `اختبار التوقعات قبل ٢٤ ساعة (مزيرعة، النصف الثاني ٢٠٢٥ — موقع واحد، ${hf.daysEvaluated} يوماً)`
                : `Truth-Scored ${hf.leadTimeLabel} (Mezaira'a, H2 2025 — single site, ${hf.daysEvaluated} days)`}
            </h3>
            <span className="text-[11px] font-mono bg-white border border-teal-200 text-[#0F766E] px-2.5 py-0.5 rounded-full">
              {isAr
                ? `سقف مقيد ${hf.budgetKwhPerDay} ك.و.س/يوم • خطأ ${hf.maeTempC}°C / ${hf.maeRhPct}% RH`
                : `Binding ${hf.budgetKwhPerDay} kWh/d • MAE ${hf.maeTempC}°C / ${hf.maeRhPct}% RH`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="bg-white border border-teal-100 rounded-xl p-3">
              <span className="text-gray-500 block">
                {isAr ? "الأمثل النظري (ERA5 Truth)" : "Perfect Oracle (ERA5 Truth)"}
              </span>
              <span className="text-base font-bold font-mono text-[#111827]">
                {hf.oracleLiters.toLocaleString()} L
              </span>
            </div>
            <div className="bg-white border border-teal-200 rounded-xl p-3">
              <span className="text-[#0F766E] font-medium block">
                {isAr ? "توقعات ٢٤ ساعة ← حقائق ERA5" : "24h Forecast → Truth Scored"}
              </span>
              <span className="text-base font-bold font-mono text-[#0F766E]">
                {hf.realForecastLiters.toLocaleString()} L ({hf.realForecastCapturePct}%)
              </span>
            </div>
            <div className="bg-white border border-teal-100 rounded-xl p-3">
              <span className="text-gray-600 block">
                {isAr ? "مؤقت ليلي ثابت (٠٠–٠٦)" : "Fixed Timer (00–06h)"}
              </span>
              <span className="text-base font-bold font-mono text-[#0369A1]">
                {hf.fixedTimerLiters.toLocaleString()} L ({hf.fixedTimerCapturePct}%)
              </span>
            </div>
            <div className="bg-white border border-teal-100 rounded-xl p-3">
              <span className="text-gray-500 block">
                {isAr ? "التشغيل النهاري (٠٨:٠٠+)" : "Naive Daytime (08:00+)"}
              </span>
              <span className="text-base font-bold font-mono text-gray-700">
                {hf.naiveDaytimeLiters.toLocaleString()} L
              </span>
            </div>
          </div>
            <p className="text-xs text-teal-950 leading-relaxed">
              {isAr ? (
                <>
                  <strong>النتيجة (مزيرعة، النصف الثاني ٢٠٢٥ — موقع واحد):</strong> جُدولت الساعات وفق أرشيف التوقعات قبل ٢٤ ساعة (previous_day1) وحُسب الماء وفق حقائق ERA5 عند حد مقيد ({hf.budgetKwhPerDay} ك.و.س/يوم). حقق التنبؤ{" "}
                  <strong>{hf.realForecastCapturePct}%</strong> مقابل <strong>{hf.fixedTimerCapturePct}%</strong> للمؤقت الليلي (+{hf.gainVsFixedTimerPct}%) — مما يؤكد أن القيمة الأساسية تأتي من اختيار الموقع والتحجيم، لا التنبؤ وحده.
                </>
              ) : (
                <>
                  <strong>Scope (Mezaira&apos;a, H2 2025 — single site, 184 days):</strong> Hours ranked by archived 24h-ahead NWP forecasts (<em>previous_day1</em>) and scored strictly against ERA5 truth at a binding {hf.budgetKwhPerDay} kWh/day cap. Result: <strong>{hf.realForecastCapturePct}%</strong> vs. <strong>{hf.fixedTimerCapturePct}%</strong> dumb night timer (+{hf.gainVsFixedTimerPct}%), confirming siting &amp; sizing carry the real value.
                </>
              )}
            </p>
        </div>
      )}

      {/* 1. 8,760h Full-Year Fair Counterfactuals & Binding 10 kWh/d Backtest */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "١. محاكاة العام الكامل (٨,٧٦٠ ساعة) ومقارنة البطاريات مع وحدات شمسية متعددة"
              : "1. Full-Year 8,760h Fair Counterfactuals & Binding 10 kWh/day Comparison"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "مقارنة عادلة بميزانية واحدة (AED 281,100): 4 وحدات نهارية بلا بطارية مقابل 3 وحدات + بطارية 54 kWh مع مؤقت ثابت 00–06."
              : "Equal AED 281,100 fleet CAPEX: 4× GEN-M1 PV-Only (19.09 kWp, 0 bat — absorbs daytime solar) vs. 3× GEN-M1 + 13.5 kWp + 54 kWh Battery + Dumb 00–06 Timer."}
          </p>
        </div>
        <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
          {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الموقع" : "Al Dhafra Site"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "٤× شمس فقط (L/yr)" : "4× PV-Only (L/yr)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "٣× بطارية+مؤقت" : "3× Bat + Timer (L/yr)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "فرق البطارية" : "Battery Shift"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "موسمي (شتاء/صيف)" : "1× LCOW (W / S)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "غبار ≥١٥٠ (س/٪)" : "Dust ≥150 (h / %L)"}</th>
                <th
                  className="py-2.5 px-4 text-end font-medium"
                  title={
                    isAr
                      ? "نتيجة اختبار حقن الضوضاء الاصطناعية عبر 2025؛ راجع القسم ٠ أعلاه للاختبار الحقيقي لتوقعات ٢٤ ساعة في مزيرعة النصف الثاني 2025 (+٢.٤٪)"
                      : "Synthetic noise-injection result across 2025 ERA5; see Section 0 above for the real 24h archived-forecast backtest (Mezaira'a H2 2025, +2.4%)"
                  }
                >
                  {isAr ? "اختبار الضوضاء vs مؤقت" : "Noise Test vs Timer"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {featuredSites.map((s) => {
                const og = s.offGridAnnual8760;
                const ds = s.dustStats;
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#111827]">
                      {isAr ? s.nameAr : s.nameEn}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-gray-700">
                      {og ? og.equalCapexMultiUnitPvOnlyLiters.toLocaleString() : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#0369A1]">
                      {og ? og.batteryFixedTimerLiters.toLocaleString() : "—"}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-end font-mono font-bold ${
                        og && og.batteryVsMultiUnitPvPct < 0 ? "text-amber-700" : "text-[#0F766E]"
                      }`}
                    >
                      {og
                        ? `${og.batteryVsMultiUnitPvPct >= 0 ? "+" : ""}${og.batteryVsMultiUnitPvPct}%`
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                      {og
                        ? `${og.winterLcowAedPerL.toFixed(2)} / ${og.summerLcowAedPerL.toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-[#B45309]">
                      {ds ? `${ds.hoursAbove150}h (${ds.waterForfeitedPctAt150}%)` : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-gray-700">
                      +{s.backtest.gainVsFixedTimerPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#FAF9F6] border-t border-[#EFECE6] text-xs text-gray-700 leading-relaxed">
          {isAr ? (
            <>
              <strong>النتائج المزدوجة (البطاريات والغبار):</strong> مقارنة الأسطول ببطارية ومؤقت مقابل ٤ وحدات شمسية فقط تمنح <strong>+١٠٤.٣٪ داخلياً في مزيرعة</strong> لكنها تنعكس إلى <strong>-١٥.٢٪ في جزيرة دلما الرطبة</strong>. كما أن أرقام تكلفة اللتر (8,760h LCOW) <strong>لا تشمل خسائر التوقف للغبار (0 ساعة إغلاق)</strong>؛ تفعيل حد ١٥٠ ميكروغرام/م³ يحجز نحو ٥–٩٪ من الماء بينما ١٠٠ ميكروغرام/م³ يحجز <strong>١٩.١٪</strong> في مزيرعة (فائدة إطالة عمر الفلتر غير مقاسة كمياً وخشونة CAMS ~٤٠ كم).
            </>
          ) : (
            <>
              <strong>Paired Counterfactual &amp; Dust Cost Disclosure:</strong> Comparing 3× fleet + battery + timer vs. 4× PV-only yields <strong>+104.3% inland at Mezaira&apos;a</strong> but reverses to <strong>-15.2% on humid Dalma Island</strong>. Baseline 8,760h LCOW figures <strong>exclude dust-lockout pauses (0 lockout hrs)</strong>; enabling the 150 µg/m³ storm guard forfeits ~5–9% water, while 100 µg/m³ forfeits <strong>19.1%</strong> in Mezaira&apos;a (filter-life benefit is unquantified and CAMS resolution is ~40 km).
            </>
          )}
        </div>
      </div>

      {/* 2. Sensitivity Analysis Panel (Uniform Efficiency/CAPEX vs Non-Uniform T_coil Shifts) */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "٢. تحليل الحساسية: التحجيم الموحد مقابل التغير غير الموحد لدرجة حرارة الملف (T_coil)"
              : "2. Sensitivity Analysis: Uniform SEC Shifts vs. Non-Uniform Coil Temperature (T_coil)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "يفرق الجدول بوضوح بين التحجيم الموحد (حيث يثبت الترتيب بديهياً) ورفع حرارة الملف (6°C و9°C) الذي يضغط الصحراء الجافة أسرع من الساحل."
              : "Distinguishes uniform SEC/CAPEX scaling (where rank preservation is trivially expected) from non-uniform coil temperature shifts (T_coil = 6°C, 9°C) that hit arid desert sites harder than humid islands."}
          </p>
        </div>
        <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
          {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "السيناريو" : "Scenario"}</th>
                <th className="py-2.5 px-3 text-start font-medium">{isAr ? "الأثر الفيزيائي" : "Behavior"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "دلما" : "Dalma"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "مزيرعة" : "Mezaira'a"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "شاه" : "Shah"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "الترتيب والملاحظة" : "Spearman Rank & Caveat"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {sensitivityRows.map((row) => (
                <tr key={row.id} className={row.id === "base-020" ? "bg-teal-50/40" : ""}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">
                    {isAr ? row.labelAr : row.labelEn}
                  </td>
                  <td className="py-2.5 px-3 text-gray-600">
                    {isAr ? row.capexChangeLabelAr : row.capexChangeLabelEn}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#0F766E]">
                    AED {row.dalmaLcowAedPerL.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                    AED {row.mezairaaLcowAedPerL.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-700">
                    AED {row.shahLcowAedPerL.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-end font-mono text-[#0369A1]">
                    <span className="font-bold">{row.rankPreservedPct.toFixed(1)}%</span>{" "}
                    <span className="font-sans text-[10.5px] text-gray-500 block">
                      {isAr ? row.rankNoteAr : row.rankNoteEn}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Published Ma Hawa / Watergen Datasheet Cross-Check (26.7°C, 60% RH) */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "مقارنة معيارية مع نشرات ماء الهوا / واترجن المنشورة (٢٦.٧°م / ٦٠٪ رطوبة)"
              : "Cross-Check Against Published Ma Hawa / Watergen Specs (26.7°C, 60% RH)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "مقارنة مخرجات نموذج ندى عند ظروف الاختبار القياسية المنشورة (mahawa.ae / watergen.com) قبل الحصول على منحنى المصنع الكامل."
              : "Evaluates NADA's psychrometric model directly at Watergen / Ma Hawa's standard published rating point (26.7°C, 60% RH, 0 m ASL)."}
          </p>
        </div>
        <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
          {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الوحدة" : "Unit Model"}</th>
                <th className="py-2.5 px-3 text-start font-medium">
                  {isAr ? "المعيار المنشور (٢٦.٧°م/٦٠٪)" : "Published Std (26.7°C / 60%)"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "إنتاج ندى vs المنشور" : "NADA Yield vs Published"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "طاقة ندى (0.20 كتالوج)" : "NADA SEC @ 0.20 Catalog"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium text-[#0F766E]">
                  {isAr ? "طاقة ندى (0.30 ميداني)" : "NADA SEC @ 0.30 Field"}
                </th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "المصدر" : "Source"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {MA_HAWA_MODELS.filter((m) => m.publishedStd267C60Rh && m.id !== "gen-m-pro").map((m) => {
                const perf = estimateHourlyAwgPerformance(26.7, 60, 0, m);
                const std = m.publishedStd267C60Rh!;
                const nadaDaily = Math.round(perf.litersPerHour * 24 * 10) / 10;
                const yieldDiffPct = std.yieldLitersPerDay
                  ? Math.round(((nadaDaily - std.yieldLitersPerDay) / std.yieldLitersPerDay) * 1000) / 10
                  : null;
                const catalogSec = perf.secKwhPerLiter;
                const catalogDiffPct = Math.round(((catalogSec - std.secKwhPerL) / std.secKwhPerL) * 1000) / 10;
                const fieldSec = Math.round(catalogSec * 1.5 * 1000) / 1000;
                const fieldDiffPct = Math.round(((fieldSec - std.secKwhPerL) / std.secKwhPerL) * 1000) / 10;

                return (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#111827]">
                      {m.name.replace("Ma Hawa ", "")}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-gray-700">
                      {std.yieldLitersPerDay ? `${std.yieldLitersPerDay.toLocaleString()} L/d, ` : "Rated 2.2 kW, "}
                      {std.secKwhPerL.toFixed(2)} kWh/L
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-gray-800">
                      {nadaDaily.toLocaleString()} L/d{" "}
                      {yieldDiffPct !== null ? (
                        <span className="text-amber-700">({yieldDiffPct > 0 ? "+" : ""}{yieldDiffPct}%)</span>
                      ) : (
                        <span className="text-gray-400">(curve req.)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-gray-600">
                      {catalogSec.toFixed(3)} ({catalogDiffPct > 0 ? "+" : ""}{catalogDiffPct}%)
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#0F766E]">
                      {fieldSec.toFixed(3)} ({fieldDiffPct > 0 ? "+" : ""}{fieldDiffPct}%)
                    </td>
                    <td className="py-2.5 px-4 text-gray-600">{std.sourceLabel}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#FAF9F6] border-t border-[#EFECE6] text-xs text-gray-700 leading-relaxed">
          {isAr ? (
            <>
              <strong>خلاصة المطابقة:</strong> تقدير ندى للإنتاج المائي <strong>تحفظي (-15.3٪ إلى -23.4٪ أقل من المنشور)</strong> فلا يبالغ باللترات، بينما يوضح العمود الأخضر أن زر <strong>0.30 Field</strong> على التبويب الأول يتطابق ضمن <strong>3.5٪–10.3٪</strong> مع استهلاك الطاقة القياسي لواترجن/ماء الهوا.
            </>
          ) : (
            <>
              <strong>Validation Takeaway:</strong> NADA&apos;s yield scaling is <strong>conservative (-15.3% to -23.4% below published output)</strong> rather than overstated, while the 0.20 kWh/L catalog optimum understates standard draw — proving why Tab 1&apos;s <strong>0.30 Field</strong> toggle matches published Watergen/Ma Hawa efficiency within <strong>3.5%–10.3%</strong> pending full T/RH chamber curves.
            </>
          )}
        </div>
      </div>

      {/* 3. Indicative Economics & Water Cost Benchmarks (Including 5-Gallon Dispenser!) */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "٣. مقارنة معايير تكلفة المياه في أبوظبي (متضمنةً عبوات ٥ جالون ١٨.٩ لتر)"
              : "3. UAE Water Cost Benchmarks (Including 5-Gallon 18.9 L Delivery & Grid vs Solar)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "الأسعار المرجعية في أبوظبي: عبوات ٥ جالون ١٨.٩ لتر (العين / أواسيس / ماي دبي، ٨–١٢ درهم/عبوة = 0.42–0.63 د/ل، تحقق ١٥ ديسمبر ٢٠٢٦) وتعرفة ADDC ٠.٢٩٤ درهم/ك.و.س."
              : "Abu Dhabi benchmarks: 18.9 L 5-gallon refills (Al Ain / Oasis / Mai Dubai, AED 8–12/jug = 0.42–0.63/L, checked 15 Dec 2026) & ADDC AED 0.294/kWh. Off-grid LCOW reflects full 8,760h simulations."}
          </p>
        </div>
        <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
          {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "مصدر الإمداد المائي" : "Water Supply Pathway"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "التكلفة بالدرهم/لتر" : "Cost Range (AED/L)"}
                </th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "متى يكسب AWG ومتى يخسر؟" : "Honest Al Dhafra Segment Verdict"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "العبوات الصغيرة (٥٠٠ مل–١.٥ لتر)" : "Retail Small Bottled Water (500 mL–1.5 L)"}
                </td>
                <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#111827]">
                  AED {WATER_BENCHMARKS_AED_PER_L.bottledMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.bottledMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-[#0F766E] font-medium">
                  {isAr
                    ? "يتفوق AWG بالطاقة الشمسية في كافة مواقع الجزر والواحات"
                    : "AWGs beat retail small bottles across coastal, island & oasis settlements"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "ماء الهوا بالطاقة الشمسية (٨,٧٦٠ ساعة، ٢٠ موقعاً)" : "NADA Off-Grid Solar AWG (8,760h across 20 sites)"}
                </td>
                <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#0F766E]">
                  AED {minOffGridLcow}–{maxOffGridLcow}/L
                </td>
                <td className="py-2.5 px-4 text-gray-700">
                  {isAr
                    ? "الشريحة الفعلية: مخيمات ليوا/مرعب الصحراوية الموسمية، المزارع والنقاط البعيدة دون شبكة، الجزر البعيدة، ونقاط الرصد البيئي المعتمدة على العبوات الصغيرة (١–٢ درهم)"
                    : "Named target users: seasonal Liwa/Moreeb desert camps, off-grid farms and outposts, outer island cabins, and remote wildlife/field stations lacking grid or 5-gal service"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "عبوات ٥ جالون (١٨.٩ لتر توصيل للمنازل والمدارس)" : "Delivered 5-Gallon (18.9 L) Office / Mosque / Home Water"}
                </td>
                <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#7C3AED]">
                  AED {WATER_BENCHMARKS_AED_PER_L.dispenser5GalMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.dispenser5GalMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-amber-800 font-medium">
                  {isAr
                    ? "أرخص من التشغيل الشمسي الداخلي (0.94+ درهم) أينما تصل شاحنات التوصيل"
                    : "Beats inland off-grid solar AWGs (AED 0.76–1.03/L) anywhere delivery trucks reach"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "ماء الهوا على شبكة الكهرباء (تعرفة ADDC)" : "Grid-Connected Ma Hawa AWG (ADDC Tariff)"}
                </td>
                <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#0369A1]">
                  AED {minGridLcow}–{maxGridLcow}/L
                </td>
                <td className="py-2.5 px-4 text-gray-700">
                  {isAr
                    ? "أرخص من الطاقة الشمسية بالبطاريات عند توفر الشبكة (0.49 مقابل 0.94 في مزيرعة)"
                    : "Cheaper than solar+battery whenever grid power exists (e.g. AED 0.49 vs 0.94/L in Mezaira'a)"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "صهاريج المياه وآبار التناضح العكسي (RO)" : "Desert Tanker & Farm Brackish RO Irrigation"}
                </td>
                <td className="py-2.5 px-3 text-end font-mono">
                  AED {WATER_BENCHMARKS_AED_PER_L.farmRoMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.truckedMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-gray-600">
                  {isAr
                    ? "لري النخيل والمحاصيل؛ لا يُستخدم AWG للري الزراعي مطلقاً"
                    : "Non-potable / bulk RO wins for agriculture; AWGs are strictly for remote drinking water"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#FAF9F6] border-t border-[#EFECE6] text-xs text-gray-700 leading-relaxed space-y-1">
          {isAr ? (
            <>
              <p>
                <strong>نطاق النموذج المالي والاستثناءات:</strong> يعتمد حساب LCOW على استهلاك خطي بسيط (معدل خصم 0٪)، وتقديرات استرشادية لتكلفة جهاز AWG (محاكاة مستقلة بانتظار منحنيات الأداء المعملية من المصنع). <strong>يستثني النموذج</strong> فوق نسبة الصيانة العامة (٤٪/سنة): فلاتر الهواء/الماء الدورية، وسائط إعادة التمعدن، فحوصات جودة المياه المخبرية، وتكاليف العمالة الميدانية.
              </p>
              <p>
                <strong>مصادر أسعار عبوات ٥ جالون (١٨.٩ لتر — تحقق ١٥ ديسمبر ٢٠٢٦):</strong> مياه العين (
                <em>alainwater.com</em>): باقة ترويجية ٢٠+٥ بـ٢٠٠ درهم = ٨.٠٠ درهم/عبوة (0.42 د/ل)، القياسية ١٠.٠٠ درهم
                (0.53 د/ل)، زيرو ١١.٠٠ درهم (0.58 د/ل)؛ مياه أواسيس (<em>ouroasis.com</em> / <em>oasisdirect.ae</em>):
                ١١.٠٠ درهم للتعبئة القياسية (0.58 د/ل، وأقل بالدفاتر)؛ ماي دبي (التوصيل في الإمارات): ١٠–١٢ درهم/عبوة
                (0.53–0.63 د/ل) ← النطاق المرجعي <strong>0.42–0.63 درهم/لتر</strong>. (ملاحظة: عبوة مصافي الرئيسية ٤
                جالون / ١٥.١٤ لتر بسعر ١٣.٥٠–١٨.٥٠ درهم على <em>masafi.com</em> ومتاجر الإمارات = 0.89–1.22 د/ل، لذا
                استُبعدت من نطاق ٥ جالون).
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>LCOW Simplifications &amp; Exclusions:</strong> Straight-line amortization (0% discount rate) with indicative AWG CAPEX (independent simulation pending manufacturer chamber curves). Beyond a generic 4%/yr O&amp;M allowance, figures <strong>exclude</strong> dedicated air/water filter cartridge replacement schedules, remineralization media, periodic lab water-quality testing, and remote site technician labor.
              </p>
              <p>
                <strong>5-Gallon (18.9 L) Sources (checked 15 Dec 2026):</strong> Al Ain Water promo bundle 20+5 for AED 200 = AED 8.00/jug (AED 0.42/L), standard AED 10.00/jug (AED 0.53/L), Zero AED 11.00/jug (AED 0.58/L) via <em>alainwater.com</em>; Oasis Water standard refill AED 11.00/jug (AED 0.58/L; coupon books lower) via <em>ouroasis.com</em> / <em>oasisdirect.ae</em>; Mai Dubai 5-gal UAE delivery AED 10–12/jug (AED 0.53–0.63/L) → benchmark range <strong>AED 0.42–0.63/L</strong>. (Note: Masafi sells a 4-gal / 15.14 L dispenser jug at AED 13.50–18.50 via <em>masafi.com</em> / UAE retailers = AED 0.89–1.22/L, excluded from 5-gal range.)
              </p>
            </>
          )}
        </div>
      </div>

      {/* 4. Thermodynamics, Ma Hawa Specs & Relay Fail-Safe */}
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">
          {isAr
            ? "٤. المعادلات الحرارية والافتراضات غير المعايرة (±١٥٪)"
            : "4. Psychrometric Equations & Uncalibrated Assumptions (±15% Band)"}
        </h3>
        <div dir="ltr" className="bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-4 font-mono text-xs text-gray-800 space-y-1.5 overflow-x-auto">
          <div>ΔW = W(T, RH, P_elev) − W_sat(T_coil = 2.5°C)   |   L/h = rated · (ΔW / ΔW_ref) · ramp(T, RH)</div>
          <div>ramp(T, RH) = min(1, 0.55 + 0.45·(T − T_min)/3) · min(1, 0.60 + 0.40·(RH − RH_min)/5)</div>
          <div>SEC(T, RH) = 0.20 kWh/L · ((Δh/ΔW) / (Δh_ref/ΔW_ref)) / (0.85 + 0.15·ramp), clamped [0.14, 1.25]</div>
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">
          {isAr
            ? "نقطة المرجع 0.20 kWh/L ودرجة حرارة الملف 2.5°C ونطاق ±15% هي افتراضات هندسية أولية وليست اختباراً معملياً لجهاز ماء الهوا؛ وقد يرتفع الاستهلاك الميداني كما أوضح جدول الحساسية أعلاه (0.30–0.40 kWh/L)."
            : "Uncalibrated Physics Disclosure: 0.20 kWh/L (30°C/80% RH), 2.5°C coil surface, low-load ramp, and ±15% uncertainty are engineering assumptions pending Ma Hawa chamber curves or a field logger — which is why Section 2 stress-tests LCOW up to 0.40 kWh/L."}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="nada-card rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٥. وحدات ماء الهوا وهندسة الأمان الآلي" : "5. Published Hardware Cutoffs & Relay Fail-Safe"}
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              {MA_HAWA_MODELS.map(
                (m) =>
                  `${m.name.replace("Ma Hawa ", "")} (${m.ratedLitersPerDay} L/d ≥${m.minTempC}°C/${m.minRhPct}%, ${m.dimensionsCm}, ${m.weightKg} kg)`
              ).join(" • ")}
            </li>
            <li>
              {isAr ? (
                <>
                  <strong>سياسة الانقطاع (Fail-Safe):</strong> يفحص <code className="font-mono">scripts/mock_relay_poll.ts</code> نقطة <code className="font-mono">/api/schedule</code>؛ وإذا انقطع الواي فاي لأكثر من ١٨٠ دقيقة، يعود القاطع تلقائياً إلى مؤقت ليلي محلي ٠٠:٠٠–٠٦:٠٠.
                </>
              ) : (
                <>
                  <strong>Relay Offline Fail-Safe:</strong> Tested via <code className="font-mono">scripts/mock_relay_poll.ts</code> against <code className="font-mono">/api/schedule</code>; if cloud polling stalls &gt;180 min, firmware reverts locally to <code className="font-mono">00:00–06:00 Asia/Dubai</code>.
                </>
              )}
            </li>
          </ul>
        </div>

        <div className="nada-card rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٦. دقة الشبكة والترخيص التجاري" : "6. Spatial Resolution & Commercial Licensing"}
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              {isAr
                ? "ERA5 (~٢٥ كم) وCAMS (~٤٠ كم) مناسبان للتصنيف الإقليمي وتحديد الأولويات، بينما تتطلب المواقع الساحلية الدقيقة فحصاً بمحطة طقس محلية."
                : "ERA5 (~25 km) and CAMS (~40 km) accurately rank Al Dhafra regions, while site commissioning benefits from a 7-day local anemometer/hygrometer check."}
            </li>
            <li>
              {isAr
                ? "يستخدم Open-Meteo تحت رخصة CC-BY 4.0 للبحث، مع مسار واضح لترخيص NCM أو Open-Meteo التجاري."
                : "Open-Meteo non-commercial CC-BY 4.0 used for research/hackathon prototyping; municipal rollout transitions to Open-Meteo Commercial or UAE NCM station feeds."}
            </li>
          </ul>
        </div>
      </div>

      {/* 7. Real User Testing — What We Learned & Changed */}
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#111827]">
              {isAr
                ? "٧. اختبارات المستخدمين الحقيقية (جولتان) — ما تعلمناه وما غيّرناه (١٥ و١٨ ديسمبر ٢٠٢٦)"
                : "7. Evidence from Real Users (2 Rounds) — What We Learned & Changed (15 & 18 Dec 2026)"}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {isAr
                ? "اختبر ٣ مستخدمين خارج الفريق النسخة الحية على https://nada-v.vercel.app عبر جولتين؛ وقد قاد كل عائق كشفوه إلى تعديل برمجي فوري في v5.0–v5.4."
                : "Three outside testers independently evaluated https://nada-v.vercel.app across 2 rounds; every friction point drove concrete v5.0–v5.4 product changes."}
            </p>
          </div>
          <span className="font-mono text-[11px] bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 rounded-full">
            {isAr ? "٣ مختبرين مستقلين • جولتان • docs/USER_TESTING.md" : "3 External Testers (2 Rounds) • docs/USER_TESTING.md"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
          <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">
                {isAr
                  ? "الجولة ١ — طالبة صيدلة سنة ثانية (غير تقنية)"
                  : "Round 1 — 2nd-Year Pharmacy Student (Non-Technical)"}
              </span>
              <span className="text-[10.5px] font-mono text-gray-500">15 Dec</span>
            </div>
            <p className="text-gray-700">
              <strong>{isAr ? "ما نجح:" : "What worked:"}</strong>{" "}
              {isAr
                ? "لخصت الفكرة بدقة في جملة واحدة (اختيار مواقع أجهزة استخلاص الماء من الهواء وحجم الطاقة الشمسية والتكلفة)، ورأت أهميتها للجهات الحكومية والبيئية حيث يصعب توصيل المياه."
                : "Captured the core idea in one sentence (\"decides where to install machines that produce water from the air and how much solar energy it needs... also about the cost\") and identified government & remote-supply buyers."}
            </p>
            <p className="text-amber-900">
              <strong>{isAr ? "ما أربكها:" : "What confused them:"}</strong>{" "}
              {isAr
                ? "مصطلحات مثل AWG وLCOW وERA5 على الشاشة الأولى بلا شرح، وعدم وضوح مكونات التكلفة، وطرحت سؤالاً مهماً: «هل الماء من الهواء الصحراوي المغبّر آمن للشرب؟»"
                : "Unexplained acronyms (AWG, LCOW, ERA5) on the first screen, missing cost breakdown, and asked: \"is water made of dusty desert air safe to drink?\""}
            </p>
            <p className="text-[#0F766E]">
              <strong>{isAr ? "التعديلات (v5.0–v5.2):" : "Changed (v5.0–v5.2):"}</strong>{" "}
              {isAr
                ? "أضفنا نوافذ شرح مبسطة (InfoTip)، ودليل المبتدئين مع بطاقة سلامة مياه الشرب (ترشيح دون ميكروني + كربون نشط + UV-C + معادن WHO)، وشريط تفصيل CAPEX، وبطاقات متوافقة كلياً مع الهاتف."
                : "Shipped InfoTip glossaries, Plain-English Beginner Guide with multi-stage WHO/UAE filtration & UV safety card on Tab 1, inline CAPEX bar, and mobile site cards."}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">
                {isAr
                  ? "الجولة ١ — مراجعة هندسية خارجية"
                  : "Round 1 — External Engineering Reviewer"}
              </span>
              <span className="text-[10.5px] font-mono text-gray-500">15 Dec</span>
            </div>
            <p className="text-gray-700">
              <strong>{isAr ? "ما نجح:" : "What worked:"}</strong>{" "}
              {isAr
                ? "حددت المشتري الفعلي بدقة: شركات أجهزة استخلاص المياه، شركات الطاقة الشمسية، البلديات، والشركات الصحراوية قبل إنفاق رأس المال على التركيب."
                : "Accurately mapped commercial buyers: AWG vendors, solar EPCs, municipalities, and desert businesses evaluating remote installation investments before spending CAPEX."}
            </p>
            <p className="text-amber-900">
              <strong>{isAr ? "ما أربكها:" : "What confused them:"}</strong>{" "}
              {isAr
                ? "كيفية اشتقاق 4.5 kWp و18 kWh للبطارية، وافتراضات كفاءة البطارية وغبار الألواح في حرارة الصيف، وتأخر ظهور استثناءات الفلاتر وتوقفات الغبار حتى التبويب الثالث."
                : "Unclear derivation of 4.5 kWp solar / 18 kWh battery numbers, hidden battery/soiling assumptions, and noticing filter/dust exclusions only later in Tab 3."}
            </p>
            <p className="text-[#0F766E]">
              <strong>{isAr ? "التعديلات (v5.0–v5.3):" : "Changed (v5.0–v5.3):"}</strong>{" "}
              {isAr
                ? "عرضنا معادلات التحجيم ومساحة الألواح (5.5 م²/kWp، PR=0.78، DoD=85%، RTE=90%) أمام التكلفة مباشرة، نقلنا الاستثناءات الخمسة للشاشة الأولى، وأضفنا اختبار الإجهاد 0.20 / 0.30 / 0.40 kWh/L."
                : "Exposed sizing math & 5.5 m²/kWp footprint (PR=0.78, DoD=85%, RTE=90%), moved the 5-item LCOW exclusions beside the price, and added 0.20 / 0.30 / 0.40 kWh/L heat stress controls."}
            </p>
          </div>

          <div className="rounded-xl bg-teal-50/50 border border-teal-200 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0C2D2B]">
                {isAr
                  ? "الجولة ٢ — مستشار قانوني (مراجعة غير تقنية)"
                  : "Round 2 — Legal Counsel (Non-Technical Check)"}
              </span>
              <span className="text-[10.5px] font-mono text-[#0F766E]">18 Dec</span>
            </div>
            <p className="text-gray-700">
              <strong>{isAr ? "ما نجح:" : "What worked:"}</strong>{" "}
              {isAr
                ? "أكد فهمه لمعظم الموقع فوراً بعد تحسينات الجولة الأولى — ما أثبت نجاح الشرح المبسط وتفادي المصطلحات للمستخدم غير الهندسي."
                : "Confirmed he understood most of the redesigned site immediately — validating Round-1 plain-English explanations for non-engineering readers."}
            </p>
            <p className="text-amber-900">
              <strong>{isAr ? "ما أربكه:" : "What confused them:"}</strong>{" "}
              {isAr
                ? "لاحظ أن «شريط الأدوات العلوي بكل تلك الأرقام الهندسية يظل مربكاً لمن لا يملك خلفية في الرياضيات والفيزياء حتى مع وجود الشرح»."
                : "Flagged that \"the toolbar with all those numbers, even when explained, is confusing for someone with no math and physics background.\""}
            </p>
            <p className="text-[#0F766E]">
              <strong>{isAr ? "التعديلات (v5.4):" : "Changed (v5.4):"}</strong>{" "}
              {isAr
                ? "أطلقنا وضع «عرض مبسط | هندسي ومعادلات» الموحّد أعلى التبويب الأول: يفتح افتراضياً على شريط احتياج بشري و٣ بطاقات صافية، مع إبقاء معادلات kWp/kWh/PR بضغطة واحدة، وتبسيط التسميات."
                : "Shipped a unified Simple View | Engineering & Math toggle at the top of Tab 1 (defaults to 1 plain-language slider + decision box + 3 jargon-free cards while keeping kWp/kWh/heat-stress 1 click away) and de-jargoned Hero/Tab-2 labels."}
            </p>
          </div>
        </div>
      </div>

      {/* 8. Novelty — Why Existing Solutions Don't Do This */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "٨. الابتكار: لماذا لا تقوم الأدوات الحالية بهذا العمل؟"
              : "8. Novelty: What NADA Solves That Existing Tools Miss"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "تجمع أدوات الطاقة الشمسية الحالية الإشعاع دون فيزياء التكثيف، بينما تذكر نشرات الأجهزة نقطة كتالوج واحدة — يدمج ندى الخمس طبقات معاً."
              : "Solar calculators model kWh without moist-air condensation; microgrid tools lack AWG coil curves; AWG brochures quote a single point. NADA fuses all 5 layers."}
          </p>
        </div>
        <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
          {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الأداة / البديل" : "Existing Tool / Baseline"}</th>
                <th className="py-2.5 px-3 text-center font-medium">{isAr ? "فيزياء ASHRAE" : "ASHRAE Coil Physics"}</th>
                <th className="py-2.5 px-3 text-center font-medium">{isAr ? "أطلس الظفرة ٨,٧٦٠س" : "20-Site 8,760h Atlas"}</th>
                <th className="py-2.5 px-3 text-center font-medium">{isAr ? "انعكاس CAPEX المتساوي" : "Equal-CAPEX Reversal"}</th>
                <th className="py-2.5 px-3 text-center font-medium">{isAr ? "معيار ٥ جالون والاستثناءات" : "5-Gal + Exclusions"}</th>
                <th className="py-2.5 px-4 text-center font-medium">{isAr ? "قاطع غبار Fail-Safe" : "Dust-Safe Relay API"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              <tr className="bg-teal-50/45 font-semibold text-[#0C2D2B]">
                <td className="py-2.5 px-4">NADA (v5.4)</td>
                <td className="py-2.5 px-3 text-center text-[#0F766E]">✓ T_coil=2.5°C, ±15%</td>
                <td className="py-2.5 px-3 text-center text-[#0F766E]">✓ 3.3× spread</td>
                <td className="py-2.5 px-3 text-center text-[#0F766E]">✓ +104.3% vs -15.2%</td>
                <td className="py-2.5 px-3 text-center text-[#0F766E]">✓ Verified AED 0.42–0.63</td>
                <td className="py-2.5 px-4 text-center text-[#0F766E]">✓ nada.relay.v2</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-gray-800">PVWatts / PVGIS</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ {isAr ? "لا ماء" : "No water physics"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ {isAr ? "شمس فقط" : "Solar kWh only"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-4 text-center text-gray-400">✗</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-gray-800">HOMER Pro / REopt</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ {isAr ? "حمل ثابت" : "Generic electric load"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ {isAr ? "موقع واحد/استيراد" : "Single-site import"}</td>
                <td className="py-2.5 px-3 text-center text-gray-500">△ {isAr ? "بلا مقارنة ١×/٣×/٤×" : "No AWG fleet flip"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ {isAr ? "بلا أسعار أبوظبي" : "No UAE water bar"}</td>
                <td className="py-2.5 px-4 text-center text-gray-400">✗</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-gray-800">
                  {isAr ? "نشرات مصنعي AWG" : "AWG Vendor Brochures"}
                </td>
                <td className="py-2.5 px-3 text-center text-gray-500">△ {isAr ? "نقطة ٢٦.٧°م/٦٠٪ فقط" : "Single 26.7°C/60% pt"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-4 text-center text-gray-400">✗</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-gray-800">
                  {isAr ? "واجهات الطقس العامة" : "Weather APIs (Open-Meteo)"}
                </td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗ T/RH {isAr ? "خام" : "raw data"}</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-3 text-center text-gray-400">✗</td>
                <td className="py-2.5 px-4 text-center text-gray-400">✗</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 9. Real-World Feasibility: Who Runs It, What It Costs & Who Benefits */}
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#111827]">
            {isAr
              ? "٩. الجدوى العملية والأثر: من يديره، كم يكلف، ومن يستفيد؟"
              : "9. Real-World Feasibility: Who Runs It, What It Costs & Who Benefits"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "نموذج تشغيلي واقعي بدون تعقيد على عمال المزارع وبانتظار التعاون الميداني المحلي في الظفرة."
              : "Zero manual daily toggling for farm staff — paired with transparent software, hardware, and scale-up impact economics."}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs leading-relaxed">
          <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-4 space-y-1.5">
            <div className="font-bold text-[#0C2D2B]">
              {isAr ? "١. من يديره؟" : "1. Who Runs It?"}
            </div>
            <p className="text-gray-700">
              {isAr
                ? "قبل الشراء: يستخدم مهندسو ماء الهوا، بلدية الظفرة، ومقاولو الطاقة الشمسية ندى لاختيار الموقع والميزانية. وأثناء التشغيل: يستعلم مفتاح DIN ذكي (Shelly Pro / Tuya / PLC) عن /api/schedule تلقائياً كل ١٥ دقيقة مع مؤقت ليلي احتياطي محلي."
                : "Pre-purchase: Ma Hawa / AWG engineers, Al Dhafra planners, and solar EPCs use the web atlas to site & size units. In daily operation: a DIN-rail Wi-Fi relay (Shelly Pro / Tuya / PLC) polls GET /api/schedule automatically — zero manual farm-worker switching."}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-4 space-y-1.5">
            <div className="font-bold text-[#0369A1]">
              {isAr ? "٢. كم يكلف؟" : "2. What Does It Cost?"}
            </div>
            <p className="text-gray-700">
              {isAr
                ? "تكلفة البرمجية والاستضافة ~٠–٢٠٠ درهم/شهر للأسطول (مع ترخيص Open-Meteo التجاري أو NCM)، وقاطع ذكي بـ١٢٠–٢٥٠ درهم للموقع (<0.5٪ من سعر GEN-M1 البالغ ٥٥ ألف درهم). تكلفة الماء الشاملة: 0.20–0.56 د/ل على الشبكة و0.58–1.03 د/ل شمسياً."
                : "Software hosting + Commercial Open-Meteo/NCM API runs ~AED 0–200/mo fleet-wide, plus ~AED 120–250 per site for a smart relay (<0.5% of an AED 55,000 GEN-M1). All-in water cost: AED 0.20–0.56/L on grid; AED 0.58–1.03/L off-grid solar."}
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-4 space-y-1.5">
            <div className="font-bold text-[#0F766E]">
              {isAr ? "٣. من يستفيد والأثر؟" : "3. Who Benefits & Impact?"}
            </div>
            <p className="text-gray-700">
              {isAr
                ? "الساحل والمدن (دلما/المرفأ/الرويس): مياه شرب دون محلول ملحي RO تنافس ٥ جالون. مخيمات ليوا والجزر البعيدة: استبدال العبوات (١–٢ د/ل). تشغيل ١٠ مخيمات نائية بـ١٥٠ لتر/يوم يتجنب ١,٠٩٥,٠٠٠ عبوة بلاستيك (~١٣.١ طن PET/سنة) ويمنع هدر ٥٤ ك.و.س بطاريات في الجزر."
                : "Towns/islands (Dalma, Al Mirfa): brine-free grid water beating 5-gal prices. Remote Liwa camps, off-grid farms & wildlife outposts: replaces AED 1–2/L plastic bottles. At just 10 × 150 L/d camps (1,500 L/d), NADA avoids 1,095,000 bottles (~13.1 t PET/yr) and prevents wasted 3.3× mis-siting."}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-2.5 text-xs text-amber-950 leading-relaxed">
          {isAr ? (
            <>
              <strong>سجل التواصل المحلي (docs/OUTREACH_LOG.md):</strong> أُرسل بريد طلب معايرة وتجربة ميدانية إلى <strong>ماء الهوا / شركة بينونة لتقنيات توليد المياه من الهواء (wg@baynunah.ae) بتاريخ ١٧ ديسمبر ٢٠٢٦</strong> — الطلب قيد الانتظار حالياً (نموذج طلابي مستقل دون أي شراكة أو اعتماد رسمي مُدّعى بعد).
            </>
          ) : (
            <>
              <strong>Local Entity Outreach Status (docs/OUTREACH_LOG.md):</strong> Technical curve &amp; pilot request sent to <strong>Ma Hawa / Baynunah Watergeneration Technologies (wg@baynunah.ae) on 17 Dec 2026</strong> — status: <em>awaiting reply</em>. Independent student prototype; no affiliation or endorsement is claimed unless confirmed.
            </>
          )}
        </div>
      </div>
    </div>
  );
}
