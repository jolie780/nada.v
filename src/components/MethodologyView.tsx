"use client";

import React from "react";
import { MA_HAWA_MODELS, getAwgModel } from "@/lib/awgModels";
import { WATER_BENCHMARKS_AED_PER_L } from "@/lib/economics";
import { recommendOffGridSystem } from "@/lib/solarSizing";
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
  const genM1 = getAwgModel("gen-m1");
  const siteLcows = atlas.sites.map(
    (s) => recommendOffGridSystem(s.annualAvgDailyLiters, s, genM1).estimatedOffGridLcowAedPerL
  );
  const minOffGridLcow = Math.min(...siteLcows).toFixed(2);
  const maxOffGridLcow = Math.max(...siteLcows).toFixed(2);

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-sm">
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-2 border-t-2 border-t-[#0C2D2B]">
        <h2 className="text-lg font-bold text-[#111827]">
          {isAr
            ? "التحقق التاريخي، اختبار المؤقت الليلي الثابت، والاقتصاديات الشفافة"
            : "Backtest Validation, Fixed-Timer Baseline, Economics & Honest Disclosures"}
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {isAr
            ? "يعرض هذا القسم النتائج الصريحة لمقارنة ندى مع المؤقت الليلي الثابت (٠٠:٠٠–٠٦:٠٠)، ويميز بين الأرشيف الحقيقي للتوقعات واختبار الحساسية الاصطناعي، ويفصح عن الافتراضات الفيزيائية والمالية."
            : "NADA separates verified open inputs from uncalibrated modeling assumptions, tests forecast dispatch against both a dumb 00:00–06:00 night timer and daytime operation, and benchmarks off-grid water costs transparently."}
        </p>
      </div>

      {/* 0. Real Archived NWP Forecast Backtest */}
      {hf && (
        <div className="bg-teal-50/50 border border-teal-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F766E]">
              {isAr
                ? `اختبار التوقعات التاريخية الحقيقية (مزيرعة • ${hf.period}، ${hf.daysEvaluated} يوماً)`
                : `Real Archived NWP Forecast Backtest (${hf.siteName} • ${hf.period}, ${hf.daysEvaluated} days)`}
            </h3>
            <span className="text-[11px] font-mono bg-white border border-teal-200 text-[#0F766E] px-2.5 py-0.5 rounded-full">
              {isAr
                ? `طاقة متساوية ${hf.budgetKwhPerDay} ك.و.س/يوم مقابل حقائق ERA5 لعام ٢٠٢٥`
                : `Equal ${hf.budgetKwhPerDay} kWh/day vs 2025 ERA5 Truth`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="bg-white border border-teal-100 rounded-xl p-3">
              <span className="text-gray-500 block">
                {isAr ? "الأمثل النظري (Oracle)" : "Perfect Oracle"}
              </span>
              <span className="text-base font-bold font-mono text-[#111827]">
                {hf.oracleLiters.toLocaleString()} L
              </span>
            </div>
            <div className="bg-white border border-teal-200 rounded-xl p-3">
              <span className="text-[#0F766E] font-medium block">
                {isAr ? "أرشيف التوقعات الحقيقي" : "Real Archived Forecast"}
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
                {isAr ? "التشغيل النهاري الساذج" : "Naive Daytime"}
              </span>
              <span className="text-base font-bold font-mono text-gray-700">
                {hf.naiveDaytimeLiters.toLocaleString()} L
              </span>
            </div>
          </div>
          <p className="text-xs text-teal-950 leading-relaxed">
            {isAr ? (
              <>
                <strong>النتيجة الرئيسية:</strong> التقطت التوقعات التاريخية الحقيقية من Open-Meteo ما نسبته{" "}
                <strong>{hf.realForecastCapturePct}%</strong> من الحد الأمثل النظري (+{hf.gainVsNaiveDaytimePct}% مقارنة بالتشغيل النهاري، و
                {hf.gainVsFixedTimerPct >= 0 ? "+" : ""}
                {hf.gainVsFixedTimerPct}% مقارنة بمؤقت ليلي ثابت من 00:00 إلى 06:00).{" "}
                <em>إفصاح:</em> يدمج أرشيف التوقعات التاريخية نماذج التنبؤ التشغيلية قصيرة المدى، لذا قد يتسع هامش الخطأ في التوقعات الممتدة لـ ٤٨ ساعة.
              </>
            ) : (
              <>
                <strong>Key finding:</strong> Real Open-Meteo archived forecasts captured{" "}
                <strong>{hf.realForecastCapturePct}%</strong> of oracle water (+{hf.gainVsNaiveDaytimePct}%
                vs daytime, {hf.gainVsFixedTimerPct >= 0 ? "+" : ""}
                {hf.gainVsFixedTimerPct}% vs a dumb 00:00–06:00 night timer).{" "}
                <em>Disclosure:</em> Open-Meteo&apos;s Historical Forecast Archive stitches operational short-range model runs, so 48h-ahead forecast error in mobile coastal fronts can be slightly wider.
              </>
            )}
          </p>
        </div>
      )}

      {/* 1. Synthetic Forecast-Noise Sensitivity Test Table */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "١. اختبار الحساسية لضوضاء التنبؤ عبر ٣٦٥ يوماً (بيانات ٢٠٢٥، ٢٠ ك.و.س/يوم)"
              : "1. Synthetic Forecast-Noise Sensitivity Test (365-Day 2025 ERA5 @ 20 kWh/day)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "اختبار حساسية اصطناعي على بيانات ERA5 لعام ٢٠٢٥ (σT=1.5°C، σRH=7%، عند ٢٠ ك.و.س/يوم) — يقارن الأمثل النظري، ندى، المؤقت الثابت (٠٠–٠٦)، والنهار."
              : atlas.backtestAssumptions}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "الموقع" : "Al Dhafra Site"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "الأمثل (لتر/سنة)" : "Oracle (L/yr)"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "ندى الاصطناعي" : "NADA Synthetic (L/yr)"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "مؤقت ٠٠–٠٦" : "Fixed Timer 00–06 (L/yr)"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "نهاري (لتر/سنة)" : "Naive Day (L/yr)"}
                </th>
                <th className="py-2.5 px-3 text-end font-medium">
                  {isAr ? "مقابل المؤقت" : "NADA vs Timer"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "مقابل النهار" : "NADA vs Day"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              {featuredSites.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">
                    {isAr ? s.nameAr : s.nameEn}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono">
                    {s.backtest.oracleAnnualLiters.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-[#0F766E] font-semibold">
                    {s.backtest.nadaForecastAnnualLiters.toLocaleString()} ({s.backtest.oracleCapturePct}%)
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-[#0369A1]">
                    {s.backtest.fixedNightTimerAnnualLiters.toLocaleString()} ({s.backtest.fixedTimerOracleCapturePct}%)
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-600">
                    {s.backtest.naiveDaytimeAnnualLiters.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono font-semibold text-gray-800">
                    {s.backtest.gainVsFixedTimerPct >= 0 ? "+" : ""}
                    {s.backtest.gainVsFixedTimerPct}%
                  </td>
                  <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                    +{s.backtest.gainVsNaiveEqualEnergyPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#FAF9F6] border-t border-[#EFECE6] text-xs text-gray-700 leading-relaxed">
          {isAr ? (
            <>
              <strong>خلاصة علمية صريحة:</strong> في دورة الرطوبة الصحراوية المتكررة بالظفرة، يلتقط المؤقت الزمني الثابت (<code className="font-mono">00:00–06:00</code>) دون أي تنبؤ ما نسبته{" "}
              <strong>٩٧.٨٪–٩٩.١٪</strong> من الكفاءة المثلى، مما يجعل إضافة التنبؤ وحده بين <strong>-0.1% و+2.0%</strong> فقط. لذا تكمن القيمة الهندسية الحقيقية لندى في: (١){" "}
              <strong>اختيار المواقع</strong> عبر تفاوت الإنتاج بمقدار ٣ أضعاف، (٢) <strong>تحجيم الطاقة الشمسية والبطاريات بتكلفة متساوية</strong>، و(٣) <strong>إغلاق عواصف الغبار PM₁₀</strong> تلقائياً.
            </>
          ) : (
            <>
              <strong>Honest Scientific Takeaway:</strong> In Al Dhafra&apos;s highly repetitive desert diurnal cycle, a dumb clock timer fixed to <code className="font-mono">00:00–06:00</code> with zero forecast already captures <strong>97.8%–99.1%</strong> of oracle efficiency, leaving only <strong>-0.1% to +2.0%</strong> extra water from forecast optimization alone. Therefore, NADA&apos;s real engineering value lies in: (1) <strong>Site Selection</strong> across Al Dhafra&apos;s 3× coastal-to-desert yield gradient, (2) <strong>Equal-CAPEX Off-Grid Solar + Battery Sizing</strong> (avoiding daytime losses), and (3) <strong>CAMS PM₁₀ Dust Lockout</strong>, which a dumb night wall-timer cannot do during shamal storms.
            </>
          )}
        </div>
      </div>

      {/* 2. Uncalibrated Physics & Assumption Disclosure */}
      <div className="nada-card rounded-2xl p-5 sm:p-6 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">
          {isAr
            ? "٢. الديناميكا الحرارية والافتراضات الفيزيائية غير المعايرة (±١٥٪)"
            : "2. Psychrometric Model & Uncalibrated Physical Assumptions (±15% Band)"}
        </h3>
        <div dir="ltr" className="bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-4 font-mono text-xs text-gray-800 space-y-1.5 overflow-x-auto">
          <div>ΔW = W(T, RH, P_elev) − W_sat(T_coil = 2.5°C)   |   L/h = rated · (ΔW / ΔW_ref) · ramp(T, RH)</div>
          <div>ramp(T, RH) = min(1, 0.55 + 0.45·(T − T_min)/3) · min(1, 0.60 + 0.40·(RH − RH_min)/5)</div>
          <div>SEC(T, RH) = 0.20 kWh/L · ((Δh/ΔW) / (Δh_ref/ΔW_ref)) / (0.85 + 0.15·ramp)</div>
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">
          {isAr
            ? "إفصاح صريح: نقطة المرجع 0.20 kWh/L (5 L/kWh عند 30°C و 80% رطوبة)، ودرجة حرارة الملف التقديرية 2.5°C، ونطاق ±15% هي افتراضات هندسية تقديرية وليست مشتقة من اختبار معملي لجهاز Ma Hawa. تغلق الفجوة عبر منحنى الأداء الفعلي من Ma Hawa أو مسجل بيانات ميداني لمدة 7 أيام."
            : "Explicit Disclosure: The 0.20 kWh/L reference anchor (30°C/80% RH), 2.5°C coil surface temperature, smooth low-load ramp, and ±15% uncertainty band are uncalibrated engineering assumptions — not empirically derived from a bench test. What closes this gap: obtaining a Ma Hawa psychrometric chamber T/RH performance curve or logging a 7-day flow-meter + kWh field trial on one unit in Liwa."}
        </p>
      </div>

      {/* 3. Ma Hawa Specs */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٣. مواصفات وحدات ماء الهوا المنشورة" : "3. Published Ma Hawa AWG Specifications"}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الطراز" : "Model"}</th>
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الفئة" : "Tier"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "السعة القصوى" : "Rated Max"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "الحدود الدنيا" : "Cutoff (T / RH)"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "المرجع المنمذج" : "Modeled Optimal Ref"}</th>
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
                    {isAr ? "5.0 L/kWh (افتراض 0.20 kWh/L)" : "5.0 L/kWh (0.20 kWh/L assumption)"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Indicative Economics & Water Cost Benchmarks */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "٤. الاقتصاديات التقديرية ومعايير تكلفة المياه في الإمارات (درهم / لتر)"
              : "4. Indicative UAE Economics & Water Cost Benchmark (AED / Liter)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "افتراضات التخطيط القابلة للتعديل في المحاكي: الألواح 3,200 درهم/kWp، البطارية 1,350 درهم/kWh، GEN-M1 ~55 ألف درهم (عمر 10 سنوات للألواح والجهاز، 7 سنوات للبطارية، صيانة 4% سنوياً)."
              : "CAPEX planning assumptions (editable in Simulator): PV AED 3,200/kWp, LiFePO₄ AED 1,350/kWh, GEN-M1 ~AED 55k (10-yr PV/AWG life, 7-yr battery, 4%/yr O&M)."}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "مصدر الإمداد المائي" : "Water Supply Pathway"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "النطاق التقديري" : "Indicative Cost Range"}
                </th>
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "الملاءمة الصريحة للظفرة" : "Honest Al Dhafra Fit"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "المياه المعبأة في الإمارات (٥٠٠ مل–١.٥ لتر)" : "UAE Bottled Potable Water (500 mL–1.5 L)"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                  AED {WATER_BENCHMARKS_AED_PER_L.bottledMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.bottledMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-[#0F766E] font-medium">
                  {isAr
                    ? "ملاءمة قوية: أرخص من المياه المعبأة في جميع المواقع الساحلية والواحات"
                    : "Strong fit: AWG beats bottled water across all coastal & oasis sites"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "ماء الهوا بالطاقة الشمسية + البطارية (٢٠ موقعاً)" : "NADA Solar + Battery AWG (1× GEN-M1 across 20 sites)"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                  AED {minOffGridLcow}–{maxOffGridLcow}/L
                </td>
                <td className="py-2.5 px-4 text-gray-600">
                  {isAr
                    ? "يتفاوت ٣× حسب الرطوبة وحجم البطارية (حاسبة تفاعلية في التبويب ١ و٢)"
                    : "Varies 3× by site humidity & battery sizing (interactive calculator in Tab 1 & 2)"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "صهاريج المياه الصحراوية" : "Desert Tanker / Trucked Potable Water"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono">
                  AED {WATER_BENCHMARKS_AED_PER_L.truckedMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.truckedMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-gray-600">
                  {isAr
                    ? "أرخص على الطرق الرئيسية؛ ينافس AWG فقط في المواقع النائية جداً"
                    : "Cheaper on main roads; solar AWG only competes at very remote off-grid outposts"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">
                  {isAr ? "آبار المزارع + تحلية التناضح العكسي (RO)" : "Agricultural Well + Brackish RO"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono">
                  AED {WATER_BENCHMARKS_AED_PER_L.farmRoMin.toFixed(2)}–{WATER_BENCHMARKS_AED_PER_L.farmRoMax.toFixed(2)}/L
                </td>
                <td className="py-2.5 px-4 text-gray-600">
                  {isAr
                    ? "غير مناسب لري المحاصيل — يُستخدم AWG لمياه الشرب النقية لا لري النخيل"
                    : "Not for crop irrigation — use AWGs for clean human drinking water, not palm irrigation"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Honest Scope, Control Loop & Commercial Licensing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="nada-card rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٥. النطاق الصريح وهندسة التحكم الآلي" : "5. Honest Scope & Control Architecture"}
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              {isAr ? (
                <>
                  <strong>القيمة الأساسية:</strong> يحدد جدوى مواقع الظفرة، ويقارن الألواح مقابل البطاريات بنفس التكلفة بالدرهم، ويتجنب عواصف الغبار عبر حدود PM₁₀.
                </>
              ) : (
                <>
                  <strong>Primary Value:</strong> Quantifies Al Dhafra siting suitability, sizes off-grid solar vs. battery honestly on equal AED CAPEX, and skips shamal dust storms via CAMS PM₁₀ lockouts.
                </>
              )}
            </li>
            <li>
              {isAr ? (
                <>
                  <strong>حلقة التحكم الآلية:</strong> يوفر <code className="font-mono">GET /api/schedule</code> بيانات JSON جاهزة لمفاتيح Wi-Fi الذكية (Shelly/Tuya) أو وحدات PLC.
                </>
              ) : (
                <>
                  <strong>Automated Control Loop:</strong> <code className="font-mono">GET /api/schedule</code> provides a standard polling payload for Shelly/Tuya Wi-Fi contactors or Modbus PLCs.
                </>
              )}
            </li>
          </ul>
        </div>

        <div className="nada-card rounded-2xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr ? "٦. دقة البيانات ومسار الترخيص التجاري" : "6. Data Resolution & Production Licensing Path"}
          </h3>
          <ul className="text-xs text-gray-600 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              {isAr ? (
                <>
                  <strong>الدقة المكانية:</strong> شبكات ERA5 (~٢٥ كم) وCAMS (~٤٠ كم) تدمج المناخ الساحلي الدقيق؛ يُنصح بالتحقق عبر محطات الأرصاد المحلية عند التركيب النهائي.
                </>
              ) : (
                <>
                  <strong>Spatial Resolution:</strong> ERA5 (~25 km) &amp; CAMS (~40 km) smooth micro-coastline humidity and road dust; field stations or Ma Hawa unit telemetry refine commissioning.
                </>
              )}
            </li>
            <li>
              {isAr ? (
                <>
                  <strong>رخصة Open-Meteo:</strong> تُستخدم حالياً للبحث والنموذج الأولي تحت CC-BY 4.0، وترقى في التشغيل البلدي إلى Open-Meteo التجاري أو المركز الوطني للأرصاد (NCM).
                </>
              ) : (
                <>
                  <strong>Open-Meteo Free Tier Notice:</strong> Used strictly for non-commercial prototyping under CC-BY 4.0; commercial deployment upgrades to Open-Meteo Commercial or UAE NCM station feeds.
                </>
              )}
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
