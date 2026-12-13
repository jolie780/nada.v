"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  MapPin,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Wifi,
  WifiOff,
} from "lucide-react";
import { MA_HAWA_MODELS, getAwgModel } from "@/lib/awgModels";
import { downloadScheduleCsv, exportSchedulePdf } from "@/lib/exportSchedule";
import {
  buildWhatsAppSummary,
  runOptimalAwgSchedule,
  type RawForecastHour,
} from "@/lib/scheduler";
import type { AtlasSite } from "@/lib/types";
import ForecastChart from "./ForecastChart";

interface ForecastWorkspaceProps {
  sites: AtlasSite[];
  selectedSite: AtlasSite;
  onSelectSite: (site: AtlasSite) => void;
  forecastHours: RawForecastHour[];
  forecastSource: "live" | "cached-offline";
  fetchedAt: string;
  dataSourceLabel: string;
  isLoadingForecast: boolean;
  onRefreshForecast: () => void;
  onProbeCustomGps: (lat: number, lon: number, label: string) => void;
  lang: "en" | "ar";
}

export default function ForecastWorkspace({
  sites,
  selectedSite,
  onSelectSite,
  forecastHours,
  forecastSource,
  fetchedAt,
  dataSourceLabel,
  isLoadingForecast,
  onRefreshForecast,
  onProbeCustomGps,
  lang,
}: ForecastWorkspaceProps) {
  const [modelId, setModelId] = useState<string>("gen-m1");
  const model = useMemo(() => getAwgModel(modelId), [modelId]);

  const [dailyEnergyBudgetKwh, setDailyEnergyBudgetKwh] = useState<number>(20);
  const [pm10Threshold, setPm10Threshold] = useState<number>(100);
  const [includeBwroOffset, setIncludeBwroOffset] = useState<boolean>(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState<boolean>(false);
  const [gpsStatus, setGpsStatus] = useState<string>("");

  const isAr = lang === "ar";

  // Keep energy budget slider scaled sensibly when user switches machine size
  const budgetBounds = useMemo(() => {
    const maxKwh = Math.max(8, Math.round(model.ratedLitersPerDay * 0.25));
    const minKwh = Math.max(1, Math.round(maxKwh * 0.08));
    const step = maxKwh > 100 ? 10 : maxKwh > 30 ? 2 : 0.5;
    return { minKwh, maxKwh, step };
  }, [model]);

  const handleModelChange = (newId: string) => {
    setModelId(newId);
    const nextModel = getAwgModel(newId);
    setDailyEnergyBudgetKwh(nextModel.recommendedDailyEnergyKwh);
  };

  const result = useMemo(
    () =>
      runOptimalAwgSchedule(
        forecastHours,
        selectedSite.elevationM,
        model,
        dailyEnergyBudgetKwh,
        pm10Threshold
      ),
    [forecastHours, selectedSite.elevationM, model, dailyEnergyBudgetKwh, pm10Threshold]
  );

  // If comparing to Abu Dhabi farm brackish RO (~55% recovery), avoiding 1 L of RO permeate
  // avoids ~1.82 L raw groundwater extraction + ~0.82 L hyper-saline reject brine.
  const aquiferSavedL = includeBwroOffset
    ? Math.round(result.smart.totalLiters / 0.55)
    : Math.round(result.smart.totalLiters);
  const brineAvoidedL = includeBwroOffset
    ? Math.max(0, aquiferSavedL - Math.round(result.smart.totalLiters))
    : 0;

  const siteDisplayName = isAr ? selectedSite.nameAr : selectedSite.nameEn;

  const whatsappText = useMemo(
    () => buildWhatsAppSummary(siteDisplayName, model.name, result, lang),
    [siteDisplayName, model.name, result, lang]
  );

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleUseMyGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus(isAr ? "المتصفح لا يدعم GPS" : "Geolocation unavailable");
      return;
    }
    setGpsStatus(isAr ? "جاري تحديد موقعك..." : "Locating...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus("");
        onProbeCustomGps(
          Math.round(pos.coords.latitude * 10000) / 10000,
          Math.round(pos.coords.longitude * 10000) / 10000,
          isAr ? "موقعي الحالي (GPS)" : "My Current Location (GPS)"
        );
      },
      () => {
        setGpsStatus(isAr ? "تم رفض إذن الموقع" : "Location access denied");
      },
      { timeout: 6000 }
    );
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* DATA PROVENANCE & FRESHNESS STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E5E3DC] rounded-xl px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {forecastSource === "live" ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F766E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
              <Wifi className="w-3.5 h-3.5" />
              {isAr ? "توقعات حية مباشرة" : "LIVE FORECAST"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309] bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
              <WifiOff className="w-3.5 h-3.5" />
              {isAr ? "نسخة مخزنة (وضع عدم الاتصال)" : "CACHED OFFLINE SNAPSHOT"}
            </span>
          )}
          <span className="text-gray-600">{dataSourceLabel}</span>
          <span className="text-gray-400 hidden sm:inline">•</span>
          <span className="font-mono text-[11px] text-gray-500 tabular-nums">
            {selectedSite.lat.toFixed(4)}°N, {selectedSite.lon.toFixed(4)}°E ({selectedSite.elevationM} m ASL)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-500 font-mono">
            {fetchedAt ? fetchedAt.slice(0, 16).replace("T", " ") : ""}
          </span>
          <button
            onClick={onRefreshForecast}
            disabled={isLoadingForecast}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E5E3DC] bg-[#F8F7F4] hover:bg-[#EFECE6] text-gray-700 font-medium transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingForecast ? "animate-spin" : ""}`} />
            {isAr ? "تحديث" : "Refresh"}
          </button>
        </div>
      </div>

      {/* CONTROL PANEL */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Location Selector */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isAr ? "١. الموقع في منطقة الظفرة" : "1. Al Dhafra Location"}
          </label>
          <div className="flex gap-1.5">
            <select
              value={sites.some((s) => s.id === selectedSite.id) ? selectedSite.id : "custom"}
              onChange={(e) => {
                const found = sites.find((s) => s.id === e.target.value);
                if (found) onSelectSite(found);
              }}
              className="flex-1 min-w-0 bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg px-2.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-[#0F766E]"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {isAr ? s.nameAr : s.nameEn}
                </option>
              ))}
              {!sites.some((s) => s.id === selectedSite.id) && (
                <option value="custom">{siteDisplayName}</option>
              )}
            </select>
            <button
              onClick={handleUseMyGps}
              title={isAr ? "استخدام موقعي الحالي GPS" : "Use My Current GPS"}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#E5E3DC] bg-[#F8F7F4] hover:bg-[#EFECE6] text-xs font-medium text-gray-700 transition"
            >
              <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
              <span className="hidden xl:inline">{isAr ? "موقعي" : "GPS"}</span>
            </button>
          </div>
          {gpsStatus && <p className="text-[11px] text-amber-700 mt-1">{gpsStatus}</p>}
        </div>

        {/* 2. Ma Hawa Unit Selector */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isAr ? "٢. طراز وحدة ماء الهوا" : "2. Ma Hawa AWG Unit"}
          </label>
          <select
            value={modelId}
            onChange={(e) => handleModelChange(e.target.value)}
            className="w-full bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg px-2.5 py-2 text-xs font-medium text-gray-900 focus:outline-none focus:border-[#0F766E]"
          >
            {MA_HAWA_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.ratedLitersPerDay.toLocaleString()} L/d) —{" "}
                {isAr ? m.tierAr : m.tierEn}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-gray-500 mt-1">
            {isAr
              ? `الحد الأدنى للتشغيل: ${model.minTempC}°C و ${model.minRhPct}% رطوبة`
              : `Operating cutoff: ≥ ${model.minTempC}°C, ≥ ${model.minRhPct}% RH`}
          </p>
        </div>

        {/* 3. Daily Energy / Solar Budget Slider */}
        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label className="text-xs font-semibold text-gray-700">
              {isAr ? "٣. ميزانية الطاقة اليومية" : "3. Daily Energy Budget"}
            </label>
            <span className="font-mono text-xs font-semibold text-[#0F766E] tabular-nums">
              {dailyEnergyBudgetKwh} kWh/d
            </span>
          </div>
          <input
            type="range"
            min={budgetBounds.minKwh}
            max={budgetBounds.maxKwh}
            step={budgetBounds.step}
            value={dailyEnergyBudgetKwh}
            onChange={(e) => setDailyEnergyBudgetKwh(parseFloat(e.target.value))}
            className="w-full nada-slider"
          />
          <p className="text-[11px] text-gray-500 mt-0.5">
            {isAr
              ? "يختار المحرك الساعات الأعلى إنتاجاً لكل كيلوواط ساعة"
              : "Optimizer selects top L/kWh hours within budget"}
          </p>
        </div>

        {/* 4. PM10 Dust-Lockout Threshold Slider */}
        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label className="text-xs font-semibold text-gray-700">
              {isAr ? "٤. حد الإغلاق عند الغبار (PM₁₀)" : "4. Dust Lockout Threshold"}
            </label>
            <span className="font-mono text-xs font-semibold text-[#B45309] tabular-nums">
              {pm10Threshold} µg/m³
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={200}
            step={5}
            value={pm10Threshold}
            onChange={(e) => setPm10Threshold(parseInt(e.target.value, 10))}
            className="w-full nada-slider"
          />
          <p className="text-[11px] text-gray-500 mt-0.5">
            {isAr
              ? "يحمي الفلاتر وجودة المياه أثناء هبوب الغبار"
              : "Pauses air intake when CAMS PM₁₀ exceeds limit"}
          </p>
        </div>
      </div>

      {/* 4-CARD KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="bg-white border border-[#E5E3DC] rounded-xl p-4">
          <span className="text-xs text-gray-500 block">
            {isAr ? "حصاد المياه المتوقع (٤٨ ساعة)" : "48h Clean Water Harvest"}
          </span>
          <div className="text-2xl font-bold text-[#111827] mt-1 font-mono">
            {result.smart.totalLiters.toLocaleString()} L
          </div>
          <span className="text-xs text-[#0F766E] font-medium block mt-1">
            {isAr
              ? `يعادل ${result.smart.bottlesAvoided500ml.toLocaleString()} عبوة بلاستيكية (٥٠٠ مل)`
              : `Displaces ${result.smart.bottlesAvoided500ml.toLocaleString()} × 500 mL plastic bottles`}
          </span>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-xl p-4">
          <span className="text-xs text-gray-500 block">
            {isAr ? "كفاءة الطاقة الذكية" : "Smart Harvest Efficiency"}
          </span>
          <div className="text-2xl font-bold text-[#0F766E] mt-1 font-mono">
            {result.smart.avgLitersPerKwh} L/kWh
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {isAr
              ? `+${result.naive.efficiencyGainPct}% أفضل من التشغيل المستمر (${result.naive.avgLitersPerKwh} L/kWh)`
              : `+${result.naive.efficiencyGainPct}% vs 24/7 run (${result.naive.avgLitersPerKwh} L/kWh)`}
          </span>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-xl p-4">
          <span className="text-xs text-gray-500 block">
            {isAr ? "حماية الفلاتر من الغبار" : "Dust Filter Protection"}
          </span>
          <div className="text-2xl font-bold text-[#B45309] mt-1 font-mono">
            {result.smart.dustLockoutHours} {isAr ? "ساعة" : "hrs locked"}
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {isAr
              ? `تم تجنب ${result.smart.dustLockoutHours} ساعة يتجاوز غبارها ${pm10Threshold} µg/m³`
              : `Skipped ${result.smart.dustLockoutHours}h above ${pm10Threshold} µg/m³ PM₁₀`}
          </span>
        </div>

        <div className="bg-white border border-[#E5E3DC] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">
              {isAr ? "توفير المياه الجوفية والطاقة" : "Aquifer & Grid Savings"}
            </span>
            <label className="inline-flex items-center gap-1 text-[10.5px] text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBwroOffset}
                onChange={(e) => setIncludeBwroOffset(e.target.checked)}
                className="rounded border-gray-300 text-[#0F766E]"
              />
              {isAr ? "مقارنة RO" : "vs Farm RO"}
            </label>
          </div>
          <div className="text-2xl font-bold text-[#0369A1] mt-1 font-mono">
            {aquiferSavedL.toLocaleString()} L
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {includeBwroOffset
              ? isAr
                ? `يمنع ${brineAvoidedL.toLocaleString()} لتر رجيع مملح (٥٥٪ كفاءة RO)`
                : `Avoids ${brineAvoidedL.toLocaleString()} L RO brine (55% recovery)`
              : isAr
              ? `وفر ${result.naive.kwhSaved} kWh (${result.naive.co2AvoidedKg} kg CO₂)`
              : `Saves ${result.naive.kwhSaved} kWh (${result.naive.co2AvoidedKg} kg CO₂)`}
          </span>
        </div>
      </div>

      {/* 48-HOUR FORECAST & SCHEDULING CHART */}
      <div className="bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[#111827]">
              {isAr
                ? `التنبؤ الساعي وجدولة التشغيل الذكي (٤٨ ساعة) — ${siteDisplayName}`
                : `48-Hour Psychrometric Forecast & Optimal Run Schedule — ${siteDisplayName}`}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {isAr
                ? "خوارزمية التحسين تختار الساعات الأعلى رطوبة والأقل غباراً ضمن ميزانية الطاقة اليومية."
                : "Fractional knapsack solver picks highest L/kWh clean-air windows inside your daily energy budget."}
            </p>
          </div>
        </div>

        <ForecastChart
          hours={result.hours}
          model={model}
          pm10Threshold={pm10Threshold}
          lang={lang}
        />
      </div>

      {/* LOWER TWO-COLUMN SECTION: ACTIONABLE RUN WINDOWS + COMPARISON TABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: RUN WINDOWS & WHATSAPP SHARE */}
        <div className="lg:col-span-6 bg-white border border-[#E5E3DC] rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F766E]" />
                {isAr ? "أفضل نوافذ التشغيل الموصى بها" : "Recommended Operating Windows"}
              </h3>
              <span className="text-xs font-mono text-[#0F766E] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                {result.smart.activeHours}h / 48h
              </span>
            </div>

            {result.windows.length === 0 ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? "لا توجد ساعات صالحة للتشغيل ضمن الحد الحالي للغبار أو الرطوبة. جرّب زيادة حد الغبار أو اختيار مدينة ساحلية من الأطلس."
                    : "No operating windows meet both the Ma Hawa humidity cutoff and your current PM₁₀ dust limit during the next 48 hours. Try raising the dust threshold or exploring coastal Al Dhafra sites."}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {result.windows.map((w, i) => {
                  const startH = w.startTime.slice(11, 16);
                  const endHNum = (parseInt(w.endTime.slice(11, 13), 10) + 1) % 24;
                  const endH = `${String(endHNum).padStart(2, "0")}:00`;
                  const dayLabel =
                    w.dayIndex === 0
                      ? isAr
                        ? "اليوم"
                        : "Day 1"
                      : isAr
                      ? "غداً"
                      : "Day 2";
                  return (
                    <div
                      key={`${w.startTime}-${i}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E3DC] bg-[#F8F7F4] px-3.5 py-2.5 text-xs tabular-nums"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0F766E]">{dayLabel}</span>
                        <span className="font-mono font-bold text-[#111827]">
                          {startH} – {endH}
                        </span>
                        <span className="text-gray-500">({w.hoursCount}h)</span>
                      </div>
                      <div className="font-mono text-gray-800">
                        <span className="font-semibold text-[#0F766E]">{w.expectedLiters} L</span>
                        <span className="text-gray-400 mx-1.5">|</span>
                        <span>{w.expectedKwh} kWh</span>
                        <span className="text-gray-400 mx-1.5">|</span>
                        <span>{w.avgLitersPerKwh} L/kWh</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Community / Farmer WhatsApp Share & Export Bar */}
          <div className="pt-3 border-t border-[#EFECE6] space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-medium transition"
              >
                {copiedWhatsApp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedWhatsApp
                  ? isAr
                    ? "تم نسخ خطة التشغيل!"
                    : "Copied Schedule!"
                  : isAr
                  ? "نسخ للواتساب"
                  : "Copy WhatsApp Plan"}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#F8F7F4] text-gray-800 text-xs font-medium transition"
              >
                <Share2 className="w-3.5 h-3.5 text-[#0F766E]" />
                {isAr ? "مشاركة عبر واتساب" : "Send via WhatsApp"}
              </a>

              <button
                onClick={() => downloadScheduleCsv(siteDisplayName, model.name, result)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#F8F7F4] text-gray-800 text-xs font-medium transition"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>

              <button
                onClick={() =>
                  exportSchedulePdf(
                    selectedSite.nameEn,
                    selectedSite.lat,
                    selectedSite.lon,
                    selectedSite.elevationM,
                    model,
                    result,
                    dataSourceLabel
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111827] hover:bg-gray-800 text-white text-xs font-medium transition"
              >
                <FileText className="w-3.5 h-3.5" />
                {isAr ? "تصدير PDF" : "Export PDF"}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: HONEST APPLES-TO-APPLES COMPARISON TABLE */}
        <div className="lg:col-span-6 bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
            <h3 className="text-sm font-semibold text-[#111827]">
              {isAr
                ? "مقارنة الأداء: جدولة ندى الذكية مقابل التشغيل المستمر"
                : "Performance Audit: NADA Optimal Schedule vs. Naive 24/7 Run"}
            </h3>
          </div>
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#EFECE6] text-gray-500">
                <th className="py-2.5 px-4 text-start font-medium">
                  {isAr ? "المؤشر" : "Metric (48 Hours)"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium text-[#0F766E]">
                  {isAr ? "جدولة ندى" : "NADA Schedule"}
                </th>
                <th className="py-2.5 px-4 text-end font-medium">
                  {isAr ? "تشغيل مستمر 24/7" : "Naive Continuous"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0EA]">
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "إجمالي المياه المنتجة" : "Water Harvested"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                  {result.smart.totalLiters} L
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                  {result.naive.totalLiters} L
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "استهلاك الكهرباء" : "Electricity Consumed"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                  {result.smart.totalKwh} kWh
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                  {result.naive.totalKwh} kWh
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "معدل الكفاءة (لتر / ك.و.س)" : "Water Yield Efficiency"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                  {result.smart.avgLitersPerKwh} L/kWh
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                  {result.naive.avgLitersPerKwh} L/kWh
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "ساعات التعرض للغبار المرتفع" : "High-PM₁₀ Filter Exposure"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                  0 hrs
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-[#B45309]">
                  {result.naive.dustExposureHours} hrs
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "التكلفة الكهربائية (تعرفة أبوظبي)" : "Electricity Cost (AED 0.294/kWh)"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#111827]">
                  AED {result.smart.electricityCostAed.toFixed(2)}
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-gray-600">
                  AED {result.naive.electricityCostAed.toFixed(2)}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-gray-800">
                  {isAr ? "توفير انبعاثات الشبكة (CO₂)" : "Grid Energy & CO₂ Saved"}
                </td>
                <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#0F766E]">
                  -{result.naive.kwhSaved} kWh ({result.naive.co2AvoidedKg} kg)
                </td>
                <td className="py-2.5 px-4 text-end font-mono text-gray-500">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
