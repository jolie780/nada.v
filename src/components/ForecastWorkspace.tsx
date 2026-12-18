"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BatteryCharging,
  Check,
  Copy,
  Cpu,
  Download,
  FileText,
  MapPin,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
} from "lucide-react";
import { buildSmartRelayPayload } from "@/lib/automationExport";
import { MA_HAWA_MODELS, getAwgModel } from "@/lib/awgModels";
import { DEFAULT_UAE_ECONOMICS } from "@/lib/economics";
import { downloadScheduleCsv, exportSchedulePdf } from "@/lib/exportSchedule";
import {
  computeWaterEnergyTradeoffCurve,
  buildWhatsAppSummary,
  runOptimalAwgSchedule,
  type RawForecastHour,
} from "@/lib/scheduler";
import { PV_AREA_M2_PER_KWP, simulateOffGridSolarVsNightShift } from "@/lib/solarSizing";
import type { AtlasSite } from "@/lib/types";
import ForecastChart from "./ForecastChart";
import InfoTip from "./InfoTip";

interface ForecastWorkspaceProps {
  sites: AtlasSite[];
  selectedSite: AtlasSite;
  onSelectSite: (site: AtlasSite) => void;
  initialModelId: string;
  initialPvKwp: number;
  initialBatteryKwh: number;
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
  initialModelId,
  initialPvKwp,
  initialBatteryKwh,
  forecastHours,
  forecastSource,
  fetchedAt,
  dataSourceLabel,
  isLoadingForecast,
  onRefreshForecast,
  onProbeCustomGps,
  lang,
}: ForecastWorkspaceProps) {
  const [modelId, setModelId] = useState<string>(initialModelId);
  const model = useMemo(() => getAwgModel(modelId), [modelId]);

  const [dailyEnergyBudgetKwh, setDailyEnergyBudgetKwh] = useState<number>(
    model.recommendedDailyEnergyKwh
  );
  const [pm10Threshold, setPm10Threshold] = useState<number>(150);
  const [pvArrayKwp, setPvArrayKwp] = useState<number>(initialPvKwp || 4.5);
  const [batteryCapacityKwh, setBatteryCapacityKwh] = useState<number>(
    initialBatteryKwh || 18
  );
  const [pvCostInput, setPvCostInput] = useState<string>(
    String(DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp)
  );
  const [batteryCostInput, setBatteryCostInput] = useState<string>(
    String(DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh)
  );
  const pvCostAedPerKwp = Math.max(
    500,
    Math.min(15000, parseInt(pvCostInput, 10) || DEFAULT_UAE_ECONOMICS.pvCostAedPerKwp)
  );
  const batteryCostAedPerKwh = Math.max(
    200,
    Math.min(10000, parseInt(batteryCostInput, 10) || DEFAULT_UAE_ECONOMICS.batteryCostAedPerKwh)
  );
  const [showSolarOverlay, setShowSolarOverlay] = useState<boolean>(true);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState<boolean>(false);
  const [copiedRelay, setCopiedRelay] = useState<boolean>(false);
  const [showFailsafeSim, setShowFailsafeSim] = useState<boolean>(false);
  const [liveRelayProbe, setLiveRelayProbe] = useState<{
    loading: boolean;
    status?: number;
    latencyMs?: number;
    source?: string;
    schema?: string;
    relayState?: string;
    error?: string;
  } | null>(null);
  const [dubaiOutageHour, setDubaiOutageHour] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("");

  useEffect(() => {
    setModelId(initialModelId);
    const m = getAwgModel(initialModelId);
    setDailyEnergyBudgetKwh(m.recommendedDailyEnergyKwh);
  }, [initialModelId]);

  useEffect(() => {
    if (initialPvKwp > 0) setPvArrayKwp(initialPvKwp);
    if (initialBatteryKwh > 0) setBatteryCapacityKwh(initialBatteryKwh);
  }, [initialPvKwp, initialBatteryKwh]);

  const isAr = lang === "ar";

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
    const scale = nextModel.ratedLitersPerDay / 220.0;
    setPvArrayKwp(Math.round(Math.max(1, 4.5 * scale) * 10) / 10);
    setBatteryCapacityKwh(Math.round(Math.max(3, 18 * scale)));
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

  const tradeoffCurve = useMemo(
    () =>
      computeWaterEnergyTradeoffCurve(
        forecastHours,
        selectedSite.elevationM,
        model,
        pm10Threshold
      ),
    [forecastHours, selectedSite.elevationM, model, pm10Threshold]
  );

  const solarSim = useMemo(
    () =>
      simulateOffGridSolarVsNightShift(
        forecastHours,
        selectedSite.elevationM,
        model,
        pvArrayKwp,
        batteryCapacityKwh,
        pm10Threshold,
        pvCostAedPerKwp,
        batteryCostAedPerKwh
      ),
    [
      forecastHours,
      selectedSite.elevationM,
      model,
      pvArrayKwp,
      batteryCapacityKwh,
      pm10Threshold,
      pvCostAedPerKwp,
      batteryCostAedPerKwh,
    ]
  );

  const siteDisplayName = isAr ? selectedSite.nameAr : selectedSite.nameEn;

  const whatsappText = useMemo(
    () => buildWhatsAppSummary(siteDisplayName, model.name, result, lang),
    [siteDisplayName, model.name, result, lang]
  );

  const relayJson = useMemo(
    () =>
      buildSmartRelayPayload(
        selectedSite.nameEn,
        selectedSite.lat,
        selectedSite.lon,
        model,
        pm10Threshold,
        result
      ),
    [selectedSite, model, pm10Threshold, result]
  );

  const apiScheduleEndpoint = `/api/schedule?lat=${selectedSite.lat}&lon=${selectedSite.lon}&model=${model.id}&budget=${dailyEnergyBudgetKwh}&pm10=${pm10Threshold}&name=${encodeURIComponent(
    selectedSite.nameEn
  )}`;

  const handleRunFailsafeTest = async (openDrawer = true) => {
    if (openDrawer) setShowFailsafeSim(true);
    setLiveRelayProbe({ loading: true });
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      const res = await fetch(apiScheduleEndpoint, { cache: "no-store" });
      const elapsed = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLiveRelayProbe({
        loading: false,
        status: res.status,
        latencyMs: elapsed,
        source: String(data.source || "live"),
        schema: String(data.schemaVersion || "nada.relay.v2"),
        relayState: String(data.relayStateNow || relayJson.relayStateNow),
      });
    } catch (err) {
      setLiveRelayProbe({
        loading: false,
        error: err instanceof Error ? err.message : "Network unreachable",
      });
    }
  };

  const handleCopyText = async (txt: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(txt);
      setter(true);
      setTimeout(() => setter(false), 2200);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  const handleUseMyGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus(isAr ? "المتصفح لا يدعم GPS" : "Geolocation unavailable");
      return;
    }
    setGpsStatus(isAr ? "جاري التحديد..." : "Locating...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus("");
        onProbeCustomGps(
          Math.round(pos.coords.latitude * 10000) / 10000,
          Math.round(pos.coords.longitude * 10000) / 10000,
          isAr ? "موقعي الحالي (GPS)" : "My Current Location (GPS)"
        );
      },
      () => setGpsStatus(isAr ? "تم رفض الإذن" : "Location denied"),
      { timeout: 6000 }
    );
  };

  // Pareto SVG Chart Geometry
  const pW = 420;
  const pH = 175;
  const pPadL = 42;
  const pPadR = 14;
  const pPadT = 16;
  const pPadB = 26;
  const maxTradeBudget = tradeoffCurve[tradeoffCurve.length - 1]?.budgetKwhPerDay || 40;
  const maxTradeLiters = Math.max(
    10,
    ...tradeoffCurve.map((p) => Math.max(p.nadaLiters, p.naiveEqualEnergyLiters))
  ) * 1.15;
  const mapPX = (b: number) => pPadL + (b / maxTradeBudget) * (pW - pPadL - pPadR);
  const mapPY = (l: number) =>
    pPadT + (pH - pPadT - pPadB) * (1 - Math.min(maxTradeLiters, l) / maxTradeLiters);

  const nadaCurvePts = tradeoffCurve
    .map((p) => `${mapPX(p.budgetKwhPerDay).toFixed(1)},${mapPY(p.nadaLiters).toFixed(1)}`)
    .join(" ");
  const naiveCurvePts = tradeoffCurve
    .map(
      (p) =>
        `${mapPX(p.budgetKwhPerDay).toFixed(1)},${mapPY(p.naiveEqualEnergyLiters).toFixed(1)}`
    )
    .join(" ");
  const reversedNaivePts = [...tradeoffCurve]
    .reverse()
    .map(
      (p) =>
        `${mapPX(p.budgetKwhPerDay).toFixed(1)},${mapPY(p.naiveEqualEnergyLiters).toFixed(1)}`
    )
    .join(" ");
  const paretoAdvantagePolygon = `${nadaCurvePts} ${reversedNaivePts}`;

  // 48h LiFePO4 Battery SoC (%) SVG Geometry
  const socW = 420;
  const socH = 74;
  const socPadL = 28;
  const socPadR = 10;
  const socPadT = 8;
  const socPadB = 16;
  const socArr = solarSim.hourlyBatterySocPct;
  const socMapX = (idx: number) =>
    socPadL + (idx / Math.max(1, socArr.length - 1)) * (socW - socPadL - socPadR);
  const socMapY = (pct: number) =>
    socPadT + (socH - socPadT - socPadB) * (1 - Math.min(100, Math.max(0, pct)) / 100);
  const socLinePts = socArr
    .map((pct, i) => `${socMapX(i).toFixed(1)},${socMapY(pct).toFixed(1)}`)
    .join(" ");
  const socAreaPts =
    socArr.length > 0
      ? `${socMapX(0).toFixed(1)},${socH - socPadB} ${socLinePts} ${socMapX(
          socArr.length - 1
        ).toFixed(1)},${socH - socPadB}`
      : "";

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* DATA PROVENANCE & FRESHNESS */}
      <div className="nada-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {forecastSource === "live" ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0F766E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
              <Wifi className="w-3.5 h-3.5" />
              {isAr ? "توقعات حية مباشرة" : "LIVE FORECAST"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309] bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
              <WifiOff className="w-3.5 h-3.5" />
              {isAr ? "نسخة مخزنة (عدم الاتصال)" : "CACHED OFFLINE SNAPSHOT"}
            </span>
          )}
          <span className="text-gray-600">{dataSourceLabel}</span>
          <span className="font-mono text-[11px] text-gray-500 tabular-nums">
            {selectedSite.lat.toFixed(4)}°N, {selectedSite.lon.toFixed(4)}°E ({selectedSite.elevationM} m)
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

      {/* CONTROL BAR */}
      <div className="nada-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isAr ? "١. الموقع في الظفرة" : "1. Al Dhafra Location"}
          </label>
          <div className="flex gap-1.5">
            <select
              value={sites.some((s) => s.id === selectedSite.id) ? selectedSite.id : "custom"}
              onChange={(e) => {
                const found = sites.find((s) => s.id === e.target.value);
                if (found) onSelectSite(found);
              }}
              className="flex-1 min-w-0 bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg px-2.5 py-2 text-xs font-medium text-gray-900"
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
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#E5E3DC] bg-[#F8F7F4] hover:bg-[#EFECE6] text-xs font-medium text-gray-700"
            >
              <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
              <span className="hidden xl:inline">GPS</span>
            </button>
          </div>
          {gpsStatus && <p className="text-[11px] text-amber-700 mt-1">{gpsStatus}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isAr ? "٢. وحدة ماء الهوا" : "2. Ma Hawa Unit"}
          </label>
          <select
            value={modelId}
            onChange={(e) => handleModelChange(e.target.value)}
            className="w-full bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg px-2.5 py-2 text-xs font-medium text-gray-900"
          >
            {MA_HAWA_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.ratedLitersPerDay.toLocaleString()} L/d)
              </option>
            ))}
          </select>
          <p className="text-[11px] text-gray-500 mt-1">
            {isAr
              ? `يتوقف الجهاز تلقائياً دون: ≥ ${model.minTempC}°C، ≥ ${model.minRhPct}% رطوبة`
              : `Auto-stops below ≥ ${model.minTempC}°C or ≥ ${model.minRhPct}% RH`}
          </p>
        </div>

        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label className="text-xs font-semibold text-gray-700 inline-flex items-center gap-1">
              {isAr ? "٣. حد الكهرباء اليومي" : "3. Daily Electricity Cap"}
              <InfoTip
                label="Daily electricity cap info"
                text={
                  isAr
                    ? "يوزع ندى هذه الميزانية على أكثر الساعات رطوبةً لتعظيم عدد اللترات لكل كيلوواط ساعة."
                    : "NADA concentrates your daily electricity budget into the highest L/kWh night hours rather than burning power evenly during hot dry afternoons."
                }
              />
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
              ? "يحصر الكهرباء اليومية في أكثر الساعات رطوبة"
              : "Limits daily power use to the most humid hours"}
          </p>
        </div>

        <div>
          <div className="flex justify-between items-baseline mb-1">
            <label className="text-xs font-semibold text-gray-700 inline-flex items-center gap-1">
              {isAr ? "٤. إيقاف العاصفة الغبارية (PM₁₀)" : "4. Sandstorm Pause Level (PM₁₀)"}
              <InfoTip
                align="end"
                label="Dust lockout info"
                text={
                  isAr
                    ? "يوقف التشغيل مؤقتاً خلال ساعات العواصف الترابية لتقليل انسداد فلاتر الهواء المسبقة (تحسين عملي للفلتر وليس بديلاً عن تنقية المياه)."
                    : "Pauses intake during heavy dust storms to reduce avoidable air pre-filter loading (protection option; post-coil filtration & UV still treat potable water)."
                }
              />
            </label>
            <span className="font-mono text-xs font-semibold text-[#B45309] tabular-nums">
              {pm10Threshold} µg/m³
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={250}
            step={5}
            value={pm10Threshold}
            onChange={(e) => setPm10Threshold(parseInt(e.target.value, 10))}
            className="w-full nada-slider"
          />
          <p className="text-[11px] text-gray-500 mt-0.5">
            {isAr
              ? "يوقف السحب أثناء الغبار الشديد لحماية الفلاتر"
              : "Pauses intake during heavy dust to protect filters"}
          </p>
        </div>
      </div>

      {/* EQUAL-ENERGY HEADLINE KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="nada-card rounded-2xl p-4 border-t-2 border-t-[#0F766E]">
          <span className="text-xs font-medium text-gray-500 block">
            {isAr ? "مقارنة الطاقة المتساوية (٤٨ ساعة)" : "Equal-Energy Baselines (Same kWh)"}
          </span>
          <div className="text-2xl font-bold text-[#0F766E] mt-1 font-mono">
            {result.fixedNightTimer.deltaVsFixedTimerPct >= 0 ? "+" : ""}
            {result.fixedNightTimer.deltaVsFixedTimerPct}%{" "}
            <span className="text-xs font-medium text-gray-600">vs Fixed Timer</span>
          </div>
          <span className="text-[11px] text-gray-600 block mt-1">
            NADA {result.smart.totalLiters}L | 00–06 Timer {result.fixedNightTimer.totalLiters}L | Day{" "}
            {result.naiveEqualEnergy.totalLiters}L (+{result.naiveEqualEnergy.extraWaterPct}%)
          </span>
        </div>

        <div className="nada-card rounded-2xl p-4 border-t-2 border-t-[#111827]">
          <span className="text-xs font-medium text-gray-500 block">
            {isAr ? "إنتاج ٤٨ ساعة (±١٥٪ نطاق ثقة)" : "48h Harvest (±15% Uncertainty)"}
          </span>
          <div className="text-2xl font-bold text-[#111827] mt-1 font-mono">
            {result.smart.totalLiters} L
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {isAr
              ? `النطاق: ${result.smart.litersLow}–${result.smart.litersHigh} لتر`
              : `Range: ${result.smart.litersLow}–${result.smart.litersHigh} L`}
          </span>
        </div>

        <div className="nada-card rounded-2xl p-4 border-t-2 border-t-[#0369A1]">
          <span className="text-xs font-medium text-gray-500 block">
            {isAr ? "كفاءة الطاقة المحققة" : "Realized Yield Efficiency"}
          </span>
          <div className="text-2xl font-bold text-[#0369A1] mt-1 font-mono">
            {result.smart.avgLitersPerKwh} L/kWh
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {isAr
              ? `النهاري: ${result.naiveEqualEnergy.avgLitersPerKwh} L/kWh`
              : `Daytime equal-kWh: ${result.naiveEqualEnergy.avgLitersPerKwh} L/kWh`}
          </span>
        </div>

        <div className="nada-card rounded-2xl p-4 border-t-2 border-t-[#B45309]">
          <span className="text-xs font-medium text-gray-500 block">
            {isAr ? "توفير تآكل الفلاتر بالغبار" : "Avoidable Filter Wear Guard"}
          </span>
          <div className="text-2xl font-bold text-[#B45309] mt-1 font-mono">
            {result.smart.dustLockoutHours} {isAr ? "ساعة" : "hrs locked"}
          </div>
          <span className="text-xs text-gray-600 block mt-1">
            {isAr
              ? `مقابل ${result.naiveEqualEnergy.dustExposureHours} ساعة تعرّض بدون ندى`
              : `${result.naiveEqualEnergy.dustExposureHours}h dusty exposure in naive run`}
          </span>
        </div>
      </div>

      {/* 48-HOUR FORECAST + SOLAR OVERLAY CHART */}
      <div className="nada-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[#111827]">
              {isAr
                ? `التنبؤ الساعي ومفارقة الشمس والرطوبة (٤٨ ساعة) — ${siteDisplayName}`
                : `48-Hour Solar-Humidity Forecast & Optimal Schedule — ${siteDisplayName}`}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {isAr
                ? "لاحظ كيف تهبط الرطوبة وقت ذروة الشمس (١٠–١٦) وترتفع ليلاً مما يبرر الجدولة وتخزين البطاريات."
                : "Notice how humidity drops sharply during midday solar peak (10:00–16:00) and rebounds overnight."}
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer bg-[#F8F7F4] border border-[#E5E3DC] px-2.5 py-1.5 rounded-lg">
            <input
              type="checkbox"
              checked={showSolarOverlay}
              onChange={(e) => setShowSolarOverlay(e.target.checked)}
              className="rounded border-gray-300 text-[#0F766E]"
            />
            {isAr ? "إظهار منحنى الشمس W/m²" : "Show Solar W/m²"}
          </label>
        </div>

        <ForecastChart
          hours={result.hours}
          model={model}
          pm10Threshold={pm10Threshold}
          showSolarOverlay={showSolarOverlay}
          lang={lang}
        />
      </div>

      {/* OFF-GRID SOLAR + BATTERY NIGHT-SHIFT SIMULATOR  &  WATER-VS-ENERGY PARETO CURVE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: EQUAL-CAPEX OFF-GRID SOLAR + BATTERY SIMULATOR */}
        <div className="lg:col-span-6 nada-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-600" />
                {isAr
                  ? "محاكي التشغيل الليلي بالبطارية (معاينة ٤٨ ساعة + إحصائيات ٨,٧٦٠ ساعة)"
                  : "Off-Grid Solar + Battery Sizer (Full-Year 8,760h vs 48h Dispatch Preview)"}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {isAr
                  ? `لـ 1× ${model.name}: يفصل بين مكسب البطارية الليلية (ضد مؤقت ٠٠–٠٦) ومكسب التنبؤ.`
                  : `For 1× ${model.name}: separates hardware battery night-shift gain from forecast optimization.`}
              </p>
            </div>
          </div>

          {/* Verified Full-Year 8,760h Fair Multi-Unit Counterfactuals */}
          {selectedSite.offGridAnnual8760 && (
            <div className="rounded-xl bg-[#0C2D2B] text-white p-3.5 space-y-1.5 text-xs tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#D4B483]">
                  {isAr
                    ? `نتيجة ٨,٧٦٠ ساعة لعام ٢٠٢٥ (نفس ميزانية AED ${selectedSite.offGridAnnual8760.fleetCapexAed.toLocaleString()})`
                    : `Full-Year 8,760h Proof (Same AED ${selectedSite.offGridAnnual8760.fleetCapexAed.toLocaleString()} Fleet Budget)`}
                </span>
                <span className="font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded">
                  8,760h LCOW: AED {selectedSite.offGridAnnual8760.annualOffGridLcowAedPerL.toFixed(2)}/L
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                <div className="bg-white/10 rounded-lg p-2">
                  <span className="text-teal-200/80 block">
                    {selectedSite.offGridAnnual8760.pvOnlyUnits}× PV-Only (0 bat)
                  </span>
                  <span className="font-mono font-bold text-white">
                    {selectedSite.offGridAnnual8760.equalCapexMultiUnitPvOnlyLiters.toLocaleString()} L/yr
                  </span>
                </div>
                <div className="bg-white/10 rounded-lg p-2">
                  <span className="text-teal-200/80 block">
                    {selectedSite.offGridAnnual8760.batteryFleetUnits}× Bat + 00–06 Timer
                  </span>
                  <span className="font-mono font-bold text-[#5EEAD4]">
                    {selectedSite.offGridAnnual8760.batteryFixedTimerLiters.toLocaleString()} L/yr (
                    {selectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct >= 0 ? "+" : ""}
                    {selectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct}%)
                  </span>
                </div>
                <div className="bg-white/10 rounded-lg p-2">
                  <span className="text-teal-200/80 block">
                    + Forecast Dispatch
                  </span>
                  <span className="font-mono font-bold text-[#D4B483]">
                    {selectedSite.offGridAnnual8760.nadaBatteryForecastLiters.toLocaleString()} L/yr (
                    {selectedSite.offGridAnnual8760.forecastVsTimerOnBatteryPct >= 0 ? "+" : ""}
                    {selectedSite.offGridAnnual8760.forecastVsTimerOnBatteryPct}%)
                  </span>
                </div>
              </div>
              <p className="text-[10.5px] text-teal-100/85">
                {selectedSite.offGridAnnual8760.batteryVsMultiUnitPvPct < 0
                  ? isAr
                    ? "في الجزر الرطبة مثل دلما، إضافة وحدات شمسية نهارية تتفوق على شراء البطاريات!"
                    : "Humid coastal insight: extra daytime PV+AWG units beat buying batteries at equal CAPEX here."
                  : isAr
                  ? "الرؤية الحقيقية تأتي من نقل التشغيل لليلاً عبر البطارية؛ وأي مؤقت زمني يحقق معظمها."
                  : "Hardware battery night-shift drives the gain vs. 4× PV-only; a simple 00–06 timer captures almost all of it."}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-gray-700">{isAr ? "قدرة الألواح (PV)" : "Solar Array (PV)"}</span>
                <span className="font-mono text-amber-700">
                  {pvArrayKwp} kWp (~{Math.round(pvArrayKwp * PV_AREA_M2_PER_KWP)} m²)
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={Math.max(15, Math.round(model.ratedLitersPerDay * 0.06), Math.ceil(pvArrayKwp))}
                step={0.5}
                value={pvArrayKwp}
                onChange={(e) => setPvArrayKwp(parseFloat(e.target.value))}
                className="w-full nada-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-gray-700 flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#0F766E]" />
                  {isAr ? "سعة البطارية (LiFePO₄)" : "Battery Storage"}
                </span>
                <span className="font-mono text-[#0F766E]">{batteryCapacityKwh} kWh</span>
              </div>
              <input
                type="range"
                min={2}
                max={Math.max(40, Math.round(model.ratedLitersPerDay * 0.25), Math.ceil(batteryCapacityKwh))}
                step={1}
                value={batteryCapacityKwh}
                onChange={(e) => setBatteryCapacityKwh(parseInt(e.target.value, 10))}
                className="w-full nada-slider"
              />
            </div>
          </div>

          {/* Live editable UAE CAPEX unit cost inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FAF9F6] border border-[#EFECE6] rounded-lg p-2.5">
            <label className="flex items-center justify-between gap-2">
              <span className="text-gray-600">{isAr ? "سعر PV (درهم/kWp)" : "PV Cost (AED/kWp)"}</span>
              <input
                type="number"
                min={500}
                max={15000}
                step={100}
                value={pvCostInput}
                onChange={(e) => setPvCostInput(e.target.value)}
                onBlur={() => setPvCostInput(String(pvCostAedPerKwp))}
                className="w-20 font-mono text-end bg-white border border-[#E5E3DC] rounded px-1.5 py-1"
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="text-gray-600">
                {isAr ? "سعر البطارية (درهم/kWh)" : "Battery (AED/kWh)"}
              </span>
              <input
                type="number"
                min={200}
                max={10000}
                step={50}
                value={batteryCostInput}
                onChange={(e) => setBatteryCostInput(e.target.value)}
                onBlur={() => setBatteryCostInput(String(batteryCostAedPerKwh))}
                className="w-20 font-mono text-end bg-white border border-[#E5E3DC] rounded px-1.5 py-1"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
            <div className="p-3 rounded-lg bg-[#F8F7F4] border border-[#E5E3DC]">
              <span className="text-[10.5px] font-medium text-gray-600 block">
                {isAr
                  ? `48h معاينة: 1× PV فقط (${solarSim.equalCapexPvOnlyKwp} kWp)`
                  : `48h Preview: 1× PV-Only (${solarSim.equalCapexPvOnlyKwp} kWp)`}
              </span>
              <span className="text-lg font-bold font-mono text-gray-800 block mt-0.5">
                {solarSim.equalCapexPvOnlyLiters} L
              </span>
              <span className="text-[10px] text-gray-500 block mt-0.5">
                {solarSim.equalCapexPvOnlyCurtailedKwh} kWh curtailed
              </span>
            </div>

            <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200">
              <span className="text-[10.5px] font-semibold text-[#0369A1] block">
                {isAr
                  ? "48h معاينة: بطارية + مؤقت ٠٠–٠٦"
                  : "48h Preview: Bat + 00–06 Timer"}
              </span>
              <span className="text-lg font-bold font-mono text-[#0369A1] block mt-0.5">
                {solarSim.batteryFixedTimerLiters} L
              </span>
              <span className="text-[10px] text-sky-900 block mt-0.5">
                {isAr ? "نفس العتاد، بلا تنبؤ" : "Same PV+Bat, zero forecast"}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200">
              <span className="text-[10.5px] font-semibold text-[#0F766E] block">
                {isAr
                  ? "48h معاينة: بطارية + جدولة ندى"
                  : "48h Preview: Bat + NADA"}
              </span>
              <span className="text-lg font-bold font-mono text-[#0F766E] block mt-0.5">
                {solarSim.nightShiftLiters} L{" "}
                <span className="text-[11px] font-semibold">
                  ({solarSim.forecastVsTimerOnBatteryPct >= 0 ? "+" : ""}
                  {solarSim.forecastVsTimerOnBatteryPct}%)
                </span>
              </span>
              <span className="text-[10px] text-teal-900 block mt-0.5">
                {isAr ? "مقارنة بالمؤقت الليلي" : "vs Fixed Timer (see Top/Tab 1 for 8,760h AED/L)"}
              </span>
            </div>
          </div>

          {/* 48h LiFePO4 Battery State-of-Charge Sparkline */}
          {socArr.length > 1 && (
            <div className="rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3 space-y-1.5">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-semibold text-gray-700">
                  {isAr
                    ? "شحن وتفريغ البطارية خلال ٤٨ ساعة (SoC %)"
                    : "48h LiFePO₄ Battery State-of-Charge Cycle (Solar Charge → Night Harvest)"}
                </span>
                <span className="font-mono text-[#0F766E] font-semibold">
                  {batteryCapacityKwh} kWh ({solarSim.usableBatteryKwh} kWh usable)
                </span>
              </div>
              <svg viewBox={`0 0 ${socW} ${socH}`} className="w-full h-[74px] block">
                <defs>
                  <linearGradient id="nadaSocGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F766E" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#0F766E" stopOpacity="0.03" />
                  </linearGradient>
                </defs>
                {[0, 50, 100].map((pct) => {
                  const y = socMapY(pct);
                  return (
                    <g key={pct}>
                      <line
                        x1={socPadL}
                        y1={y}
                        x2={socW - socPadR}
                        y2={y}
                        stroke="#E5E3DC"
                        strokeDasharray="3 3"
                        strokeWidth="0.9"
                      />
                      <text
                        x={socPadL - 4}
                        y={y + 3}
                        textAnchor="end"
                        fill="#9CA3AF"
                        fontSize="8.5"
                        fontFamily="monospace"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}
                <polygon points={socAreaPts} fill="url(#nadaSocGrad)" />
                <polyline
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  points={socLinePts}
                />
                <text x={socPadL} y={socH - 3} fill="#6B7280" fontSize="8.5" fontFamily="monospace">
                  0h
                </text>
                <text
                  x={socMapX(Math.floor(socArr.length / 2))}
                  y={socH - 3}
                  textAnchor="middle"
                  fill="#6B7280"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  24h
                </text>
                <text
                  x={socW - socPadR}
                  y={socH - 3}
                  textAnchor="end"
                  fill="#6B7280"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  48h
                </text>
              </svg>
            </div>
          )}

          <p className="text-[11px] text-gray-500 leading-relaxed">
            {isAr
              ? `معادلة التحجيم والمساحة: ~${Math.round(pvArrayKwp * PV_AREA_M2_PER_KWP)} م² مساحة الألواح (5.5 م²/kWp). تشغيل نهاري بنفس الألواح (${pvArrayKwp} kWp بدون بطارية) ينتج ${solarSim.directMiddayLiters} L فقط. الثوابت: PR=0.78، DoD=85%، RTE=90%؛ عمر 10 سنوات للألواح/الجهاز و7 سنوات للبطارية + 4%/سنة صيانة عامة.`
              : `Sizing & Space Basis (~${Math.round(pvArrayKwp * PV_AREA_M2_PER_KWP)} m² PV @ 5.5 m²/kWp): Direct Same-PV (${pvArrayKwp} kWp, 0 bat) = ${solarSim.directMiddayLiters} L. Constants: PV = kWh/d ÷ (Sun hrs × 0.78 PR × 0.90 RTE); DoD=85%; 10yr AWG/PV, 7yr Battery, 0% discount + 4%/yr O&M.`}
          </p>
        </div>

        {/* RIGHT: WATER-VS-ENERGY PARETO TRADE-OFF CURVE */}
        <div className="lg:col-span-6 nada-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-[#111827]">
                {isAr
                  ? "منحنى المفاضلة: المياه المنتجة مقابل ميزانية الطاقة"
                  : "Water-vs-Energy Trade-Off Curve (Equal Energy Comparison)"}
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-gray-600">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-[2px] bg-[#0F766E] inline-block" /> NADA Optimal
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0 border-t-2 border-dashed border-[#6B7280] inline-block" /> Daytime Equal-kWh
                </span>
              </div>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              {isAr
                ? "عند أي ميزانية طاقة، ينتج ندى مياهاً أكثر أو مساويةً للتشغيل غير المجدول بدون تعرّض للغبار."
                : "Across every energy budget, NADA produces strictly more clean water than unscheduled daytime operation."}
            </p>
          </div>

          <svg viewBox={`0 0 ${pW} ${pH}`} className="w-full h-[175px] bg-[#FAF9F6] border border-[#EFECE6] rounded-lg">
            {[0, 0.5, 1].map((f) => {
              const lVal = Math.round(maxTradeLiters * f);
              const y = mapPY(lVal);
              return (
                <g key={f}>
                  <line x1={pPadL} y1={y} x2={pW - pPadR} y2={y} stroke="#EAE7E0" strokeWidth="1" />
                  <text x={pPadL - 6} y={y + 3} textAnchor="end" fill="#6B7280" fontSize="9.5" fontFamily="monospace">
                    {lVal}L
                  </text>
                </g>
              );
            })}

            <polygon points={paretoAdvantagePolygon} fill="#0F766E" fillOpacity="0.10" />
            <polyline
              fill="none"
              stroke="#6B7280"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              points={naiveCurvePts}
            />
            <polyline fill="none" stroke="#0F766E" strokeWidth="2.5" strokeLinejoin="round" points={nadaCurvePts} />

            {/* Current budget dot */}
            <circle
              cx={mapPX(Math.min(maxTradeBudget, dailyEnergyBudgetKwh))}
              cy={mapPY(result.smart.totalLiters)}
              r="4.5"
              fill="#0F766E"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />

            <text x={pPadL} y={pH - 7} fill="#6B7280" fontSize="9" fontFamily="monospace">
              0 kWh/d
            </text>
            <text x={pW - pPadR} y={pH - 7} textAnchor="end" fill="#6B7280" fontSize="9" fontFamily="monospace">
              {maxTradeBudget} kWh/d
            </text>
          </svg>
        </div>
      </div>

      {/* LOWER TWO COLUMNS: RUN WINDOWS + SMART-RELAY AUTOMATION / APPLES-TO-APPLES TABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 nada-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0F766E]" />
              {isAr ? "أوقات التشغيل والتحكم التلقائي" : "Operating Windows & Automated Relay Control"}
            </h3>
            <span
              className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded ${
                relayJson.relayStateNow === "ON"
                  ? "bg-teal-100 text-teal-900"
                  : "bg-gray-100 text-gray-700"
              }`}
            >
              RELAY NOW: {relayJson.relayStateNow}
            </span>
          </div>

          {result.windows.length === 0 ? (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isAr
                  ? "لا توجد نوافذ تشغيل ضمن حدود الغبار والرطوبة الحالية."
                  : "No operating windows meet both humidity cutoffs and dust threshold in the next 48h."}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {result.windows.map((w, i) => {
                const startH = w.startTime.slice(11, 16);
                const endHNum = (parseInt(w.endTime.slice(11, 13), 10) + 1) % 24;
                const endH = `${String(endHNum).padStart(2, "0")}:00`;
                const dayLabel = w.dayIndex === 0 ? (isAr ? "اليوم" : "Day 1") : isAr ? "غداً" : "Day 2";
                return (
                  <div
                    key={`${w.startTime}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E3DC] bg-[#F8F7F4] px-3 py-2 text-xs tabular-nums"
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

          {/* IoT / Smart-Plug REST API Endpoint Preview */}
          <div className="rounded-lg bg-[#F8F7F4] border border-[#E5E3DC] p-3 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-gray-700">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#0F766E]" />
                {isAr ? "واجهة الأتمتة للمفاتيح الذكية (JSON API)" : "Smart-Relay / PLC Polling Endpoint"}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (showFailsafeSim) {
                      setShowFailsafeSim(false);
                    } else {
                      handleRunFailsafeTest(true);
                    }
                  }}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#E5E3DC] text-[#111827] hover:bg-teal-50 hover:text-[#0F766E] transition"
                >
                  {showFailsafeSim
                    ? isAr
                      ? "إغلاق الاختبار"
                      : "Hide Test"
                    : isAr
                    ? "اختبار حي + الطوارئ"
                    : "Test Live & Fail-Safe"}
                </button>
                <a
                  href={apiScheduleEndpoint}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[#0F766E] hover:underline font-mono"
                >
                  Open JSON ↗
                </a>
              </div>
            </div>
            <div className="font-mono text-[10.5px] text-gray-600 truncate bg-white border border-[#E5E3DC] rounded px-2 py-1">
              GET {apiScheduleEndpoint}
            </div>
            <div className="text-[11px] text-teal-900 bg-teal-50/80 border border-teal-200 rounded px-2.5 py-1.5">
              <strong>{isAr ? "وضع الطوارئ الآمن (Fail-Safe):" : "Offline Fail-Safe Policy:"}</strong>{" "}
              {isAr
                ? `عند انقطاع الإنترنت لأكثر من ${relayJson.failsafePolicy.stalePayloadTimeoutMinutes} دقيقة، يعود المفتاح محلياً لمؤقت ٠٠:٠٠–٠٦:٠٠ تلقائياً.`
                : `Reverts to ${relayJson.failsafePolicy.fallbackWindowLocal} local clock timer if API polling stalls > ${relayJson.failsafePolicy.stalePayloadTimeoutMinutes} min (~95% efficiency retained).`}
            </div>
            {showFailsafeSim && (
              <div className="rounded-lg bg-[#0C2D2B] text-white p-3 space-y-1.5 text-[11px] font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#D4B483] font-semibold">
                    {isAr ? "فحص واجهة JSON ومحاكاة انقطاع الاتصال:" : "LIVE API POLL + FAIL-SAFE TRACE:"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRunFailsafeTest(false)}
                      className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white text-[10px]"
                    >
                      {isAr ? "إعادة فحص API" : "Re-Poll API"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDubaiOutageHour((prev) =>
                          prev === null ? new Date(Date.now() + 4 * 3600 * 1000).getUTCHours() : null
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition ${
                        dubaiOutageHour !== null
                          ? "bg-amber-400 text-[#0C2D2B]"
                          : "bg-white/15 hover:bg-white/25 text-white"
                      }`}
                    >
                      {dubaiOutageHour !== null
                        ? isAr
                          ? "إلغاء المحاكاة"
                          : "Restore Wi-Fi"
                        : isAr
                        ? "محاكاة انقطاع Wi-Fi"
                        : "Simulate Wi-Fi Drop (>180m)"}
                    </button>
                  </div>
                </div>
                <div>
                  {liveRelayProbe?.loading
                    ? "1. Live GET /api/schedule -> polling server..."
                    : liveRelayProbe?.error
                    ? `1. Live GET /api/schedule -> unreachable (${liveRelayProbe.error}) -> triggering fallback`
                    : liveRelayProbe
                    ? `1. Live GET /api/schedule -> HTTP ${liveRelayProbe.status} (${liveRelayProbe.latencyMs} ms) | source=${liveRelayProbe.source} | schema=${liveRelayProbe.schema} | state=${liveRelayProbe.relayState}`
                    : `1. Cloud Poll: schema=${relayJson.schemaVersion} | state=${relayJson.relayStateNow} | guard=PM10≥${pm10Threshold} µg/m³`}
                </div>
                <div>
                  2. Outage Policy (&gt;{relayJson.failsafePolicy.stalePayloadTimeoutMinutes}m stale) → Engage{" "}
                  {relayJson.failsafePolicy.offlineFallbackMode} ({relayJson.failsafePolicy.fallbackWindowLocal})
                </div>
                <div className={dubaiOutageHour !== null ? "text-amber-300 font-semibold" : "text-[#5EEAD4]"}>
                  {dubaiOutageHour !== null
                    ? `3. FAIL-SAFE ACTIVE: Current Dubai hour ${String(dubaiOutageHour).padStart(
                        2,
                        "0"
                      )}:00 → Local Contactor=${
                        dubaiOutageHour >= 0 && dubaiOutageHour < 6 ? "ON" : "OFF"
                      } (02:00=ON, 14:00=OFF • ~95% efficiency retained)`
                    : "3. Local Clock Rule → 02:00 Dubai: ON | 14:00 Dubai: OFF (~95% water capture retained)"}
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => handleCopyText(JSON.stringify(relayJson, null, 2), setCopiedRelay)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111827] hover:bg-gray-800 text-white text-xs font-medium transition"
            >
              {copiedRelay ? <Check className="w-3.5 h-3.5" /> : <Cpu className="w-3.5 h-3.5" />}
              {copiedRelay
                ? isAr
                  ? "تم نسخ JSON"
                  : "Copied Relay JSON"
                : isAr
                ? "نسخ JSON للتشغيل الآلي"
                : "Copy Relay JSON"}
            </button>

            <button
              onClick={() => handleCopyText(whatsappText, setCopiedWhatsApp)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-medium transition"
            >
              {copiedWhatsApp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedWhatsApp
                ? isAr
                  ? "تم نسخ خطة الواتساب"
                  : "Copied!"
                : isAr
                ? "نسخ للواتساب"
                : "Copy WhatsApp"}
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#F8F7F4] text-gray-800 text-xs font-medium"
            >
              <Share2 className="w-3.5 h-3.5 text-[#0F766E]" />
              WhatsApp
            </a>

            <button
              onClick={() => downloadScheduleCsv(siteDisplayName, model.name, result, selectedSite.nameEn)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#F8F7F4] text-gray-800 text-xs font-medium"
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
                  dataSourceLabel,
                  solarSim,
                  pvCostAedPerKwp,
                  batteryCostAedPerKwh,
                  selectedSite.offGridAnnual8760?.annualOffGridLcowAedPerL
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#F8F7F4] text-gray-800 text-xs font-medium"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* RIGHT: HONEST 4-COLUMN APPLES-TO-APPLES AUDIT TABLE */}
        <div className="lg:col-span-6 nada-card rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E3DC] bg-[#FAF9F6]">
            <h3 className="text-sm font-semibold text-[#111827]">
              {isAr
                ? "مقارنة عادلة بنفس الطاقة: ندى مقابل المؤقت الليلي والتشغيل النهاري"
                : "Apples-to-Apples Audit: NADA vs. Fixed Night Timer & Daytime Same-kWh"}
            </h3>
          </div>
          <div className="sm:hidden px-4 py-1.5 bg-[#FAF9F6] border-b border-[#EFECE6] text-[10.5px] text-gray-500">
            {isAr ? "اسحب الجدول ↔" : "Swipe table horizontally ↔"}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-xs tabular-nums border-collapse">
              <thead>
                <tr className="border-b border-[#EFECE6] text-gray-500">
                  <th className="py-2.5 px-3 text-start font-medium">
                    {isAr ? "المؤشر (٤٨ ساعة)" : "Metric (48h)"}
                  </th>
                  <th className="py-2.5 px-2.5 text-end font-medium text-[#0F766E]">
                    {isAr ? "ندى" : "NADA"}
                  </th>
                  <th className="py-2.5 px-2.5 text-end font-medium text-[#0369A1]">
                    {isAr ? "مؤقت ٠٠–٠٦" : "Timer 00–06"}
                  </th>
                  <th className="py-2.5 px-2.5 text-end font-medium">
                    {isAr ? "نهاري" : "Day Same-kWh"}
                  </th>
                  <th className="py-2.5 px-3 text-end font-medium text-gray-400">
                    {isAr ? "٢٤/٧" : "24/7 Ref"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F0EA]">
                <tr>
                  <td className="py-2.5 px-3 text-gray-800">
                    {isAr ? "المياه المنتجة" : "Water Harvested"}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono font-semibold text-[#0F766E]">
                    {result.smart.totalLiters} L
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-[#0369A1]">
                    {result.fixedNightTimer.totalLiters} L
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {result.naiveEqualEnergy.totalLiters} L
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-500">
                    {result.maxUnconstrained.totalLiters} L
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-gray-800">
                    {isAr ? "الطاقة المستهلكة" : "Energy Used"}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono font-semibold text-[#111827]">
                    {result.smart.totalKwh} kWh
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {result.fixedNightTimer.totalKwh} kWh
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {result.naiveEqualEnergy.totalKwh} kWh
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-500">
                    {result.maxUnconstrained.totalKwh} kWh
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-gray-800">
                    {isAr ? "كفاءة الإنتاج" : "Efficiency (L/kWh)"}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono font-semibold text-[#0F766E]">
                    {result.smart.avgLitersPerKwh}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-[#0369A1]">
                    {result.fixedNightTimer.avgLitersPerKwh}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {result.naiveEqualEnergy.avgLitersPerKwh}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-500">
                    {result.maxUnconstrained.avgLitersPerKwh}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-gray-800">
                    {isAr ? "ساعات التعرض للغبار" : "Dust Exposure"}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono font-semibold text-[#0F766E]">
                    0 hrs
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-[#B45309]">
                    {result.fixedNightTimer.dustExposureHours} hrs
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-[#B45309]">
                    {result.naiveEqualEnergy.dustExposureHours} hrs
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-500">
                    {result.maxUnconstrained.dustExposureHours} hrs
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-gray-800">
                    {isAr ? "عبوات ٥٠٠ مل" : "500mL Bottles"}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono font-semibold text-[#111827]">
                    {result.smart.bottlesAvoided500ml}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {Math.round(result.fixedNightTimer.totalLiters / 0.5)}
                  </td>
                  <td className="py-2.5 px-2.5 text-end font-mono text-gray-700">
                    {Math.round(result.naiveEqualEnergy.totalLiters / 0.5)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono text-gray-500">
                    {Math.round(result.maxUnconstrained.totalLiters / 0.5)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-[#FAF9F6] border-t border-[#EFECE6] text-[11px] text-gray-600">
            {isAr
              ? "ملاحظة: يلتقط المؤقت الليلي الثابت (٠٠–٠٦) نحو ٩٥٪ من كفاءة الرطوبة في الليالي الصافية، لكنه لا يتجنب عواصف الغبار ولا يوازن حجم البطارية مقابل الألواح."
              : "Transparency: A fixed 00:00–06:00 night timer already captures ~95% of optimal humidity on clear nights; NADA's edge is siting, equal-CAPEX PV/battery sizing, and locking out high-PM₁₀ dust hours."}
          </div>
        </div>
      </div>
    </div>
  );
}
