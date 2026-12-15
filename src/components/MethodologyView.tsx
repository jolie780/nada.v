"use client";

import React from "react";
import { MA_HAWA_MODELS } from "@/lib/awgModels";
import { WATER_BENCHMARKS_AED_PER_L, computeSensitivityMatrix } from "@/lib/economics";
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
  const minGridLcow = gridLcows.length ? Math.min(...gridLcows).toFixed(2) : "0.22";
  const maxGridLcow = gridLcows.length ? Math.max(...gridLcows).toFixed(2) : "0.54";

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
                ? `اختبار التوقعات قبل ٢٤ ساعة مُقيَّماً على حقائق ERA5 (مزيرعة • ${hf.daysEvaluated} يوماً)`
                : `Truth-Scored ${hf.leadTimeLabel} (${hf.siteName} • ${hf.period}, ${hf.daysEvaluated} days)`}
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
                <strong>النتيجة غير الدائرية:</strong> جُدولت الساعات وفق أرشيف التوقعات قبل ٢٤ ساعة (previous_day1) وحُسب الماء الفعلي وفق حقائق ERA5 فقط عند حد مقيد ({hf.budgetKwhPerDay} ك.و.س/يوم). حقق التنبؤ{" "}
                <strong>{hf.realForecastCapturePct}%</strong> من الحد الأمثل (<strong>+{hf.gainVsFixedTimerPct}%</strong> فوق المؤقت الليلي البسيط {hf.fixedTimerCapturePct}%، و+{hf.gainVsNaiveDaytimePct}% فوق النهار).
              </>
            ) : (
              <>
                <strong>Non-circular verification:</strong> Hours are ranked using archived 24h-ahead NWP forecasts (<em>previous_day1</em>) and water yield is scored strictly against ERA5 reanalysis truth under a binding {hf.budgetKwhPerDay} kWh/day constraint. Result: <strong>{hf.realForecastCapturePct}%</strong> oracle capture (+{hf.gainVsFixedTimerPct}% over a dumb 00:00–06:00 timer at {hf.fixedTimerCapturePct}%, +{hf.gainVsNaiveDaytimePct}% over daytime).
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
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "الموقع" : "Al Dhafra Site"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "٤× شمس فقط (L/yr)" : "4× PV-Only (L/yr)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "٣× بطارية+مؤقت" : "3× Bat + Timer (L/yr)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "فرق البطارية" : "Battery Shift"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "موسمي (شتاء/صيف)" : "1× LCOW (W / S)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "غبار ≥١٥٠ (س/٪)" : "Dust ≥150 (h / %L)"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "التنبؤ vs مؤقت" : "24h Forecast vs Timer"}</th>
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
              <strong>رؤية هندسية حقيقية:</strong> على الجزر الرطبة مثل <strong>دلما</strong>، شراء ٤ وحدات شمسية بلا بطارية (+٨٦,٦٠٤ لتر) يتفوق على ٣ وحدات ببطارية (-١٥.٢٪) لأن الرطوبة مرتفعة نهاراً أيضاً. أما في الصحراء الداخلية (<strong>مزيرعة</strong>)، تضاعف البطارية + مؤقت ٠٠–٠٦ الإنتاج (+١٠٤.٣٪). ويمثل إغلاق الغبار عند ١٥٠ ميكروغرام/م³ (~٢–١١٪ فاقد مائي) ميزة أمان للفلاتر وليس محركاً مالياً بسبب خشونة شبكة CAMS (~٤٠ كم).
            </>
          ) : (
            <>
              <strong>Key Systems Finding:</strong> On humid islands like <strong>Dalma</strong>, spending the battery budget on a 4th AWG + midday PV yields <strong>more</strong> water (`86,604 vs 73,436 L/yr`, `-15.2%` battery delta) because daytime RH is already ~67%. Inland (<strong>Mezaira&apos;a</strong>), moving energy to night via batteries + a simple clock timer doubles equal-CAPEX yield (<strong>+104.3%</strong>). Dust lockout (150 µg/m³ storm guard, ~{featuredSites[0]?.dustStats?.hoursAbove150 ?? 609}h) is framed purely as a filter safety option due to CAMS ~40 km resolution.
            </>
          )}
        </div>
      </div>

      {/* 2. Sensitivity Analysis Panel (SEC 0.20 / 0.30 / 0.40 kWh/L & CAPEX ±25%) */}
      <div className="nada-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
          <h3 className="text-sm font-bold text-[#111827]">
            {isAr
              ? "٢. تحليل الحساسية: ماذا لو كانت الكفاءة الحقيقية أسوأ من مرجع 0.20 kWh/L؟"
              : "2. Sensitivity Analysis: Efficiency Anchors (0.20 → 0.40 kWh/L) & CAPEX Variance (±25%)"}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isAr
              ? "يختبر ثبات ترتيب المواقع العشرين وتغير تكلفة اللتر (AED/L) عند تضاعف استهلاك الطاقة أو تغير أسعار المعدات."
              : "Tests how LCOW shifts under conservative real-world energy draw (0.30 & 0.40 kWh/L) and proves coastal-to-desert site rankings remain invariant."}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">{isAr ? "السيناريو" : "Scenario"}</th>
                <th className="py-2.5 px-3 text-start font-medium">{isAr ? "الافتراض" : "Assumption"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "دلما (AED/L)" : "Dalma (AED/L)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "مزيرعة (AED/L)" : "Mezaira'a (AED/L)"}</th>
                <th className="py-2.5 px-3 text-end font-medium">{isAr ? "شاه (AED/L)" : "Shah (AED/L)"}</th>
                <th className="py-2.5 px-4 text-end font-medium">{isAr ? "ثبات الترتيب" : "Atlas Rank Stability"}</th>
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
                  <td className="py-2.5 px-4 text-end font-mono font-bold text-[#0369A1]">
                    {row.rankPreservedPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
              ? "الأسعار المرجعية في أبوظبي: العين/ماي دبي/مصافي ١٨.٩ لتر ~٨–١٣ درهم، وتعرفة ADDC ٠.٢٩٤ درهم/ك.و.س، وأسعار التخطيط قابلة للتعديل في المحاكي."
              : "Abu Dhabi benchmarks: 18.9L 5-gallon refills (Al Ain / Mai Dubai / Masafi ~AED 8–13/jug) & ADDC AED 0.294/kWh. Off-grid LCOW reflects full 8,760h simulations."}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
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
                    ? "الشريحة المستهدفة فقط: المواقع البعيدة دون شبكة كهرباء أو توصيل ٥ جالون منتظم"
                    : "True niche: remote off-grid outposts/eco-camps without grid power or trucked 5-gal service"}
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
              {MA_HAWA_MODELS.map((m) => `${m.name.replace("Ma Hawa ", "")} (${m.ratedLitersPerDay} L/d ≥${m.minTempC}°C/${m.minRhPct}%)`).join(" • ")}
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
    </div>
  );
}
