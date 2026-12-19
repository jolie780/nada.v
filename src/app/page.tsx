"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Compass, Languages, PlayCircle, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import atlasJson from "@/data/alDhafraAtlas.json";
import cachedForecastJson from "@/data/cachedForecast.json";
import type { RawForecastHour } from "@/lib/scheduler";
import type { AtlasDataset, AtlasSite } from "@/lib/types";
import AlDhafraAtlasView from "@/components/AlDhafraAtlasView";
import DemoVideoView from "@/components/DemoVideoView";
import ForecastWorkspace from "@/components/ForecastWorkspace";
import MethodologyView from "@/components/MethodologyView";

const ATLAS = atlasJson as AtlasDataset;

type ActiveTab = "atlas" | "forecast" | "methodology" | "demo";

export default function NadaAppPage() {
  // Lead with Deployment Atlas & Siting as the primary executive planning tool
  const [activeTab, setActiveTab] = useState<ActiveTab>("atlas");
  const [lang, setLang] = useState<"en" | "ar">("en");
  const [selectedSite, setSelectedSite] = useState<AtlasSite>(ATLAS.sites[0]);
  const [plannerModelId, setPlannerModelId] = useState<string>("gen-m1");
  const [plannerPvKwp, setPlannerPvKwp] = useState<number>(4.5);
  const [plannerBatteryKwh, setPlannerBatteryKwh] = useState<number>(18);

  const [forecastHours, setForecastHours] = useState<RawForecastHour[]>(
    cachedForecastJson.hours as RawForecastHour[]
  );
  const [forecastSource, setForecastSource] = useState<"live" | "cached-offline">("cached-offline");
  const [fetchedAt, setFetchedAt] = useState<string>(cachedForecastJson.fetchedAt);
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    cachedForecastJson.dataSource
  );
  const [isLoadingForecast, setIsLoadingForecast] = useState<boolean>(false);
  const [offlineDemoMode, setOfflineDemoMode] = useState<boolean>(false);
  const fetchSeqRef = useRef<number>(0);
  const lastFetchedKeyRef = useRef<string>("");

  const isAr = lang === "ar";

  const applyCachedOfflineSnapshot = useCallback(
    (labelSuffix = "") => {
      setForecastHours(cachedForecastJson.hours as RawForecastHour[]);
      setForecastSource("cached-offline");
      setFetchedAt(cachedForecastJson.fetchedAt);
      setDataSourceLabel(`${cachedForecastJson.dataSource}${labelSuffix}`);
      setIsLoadingForecast(false);
    },
    []
  );

  const fetchSiteForecast = useCallback(
    async (site: AtlasSite) => {
      const reqId = ++fetchSeqRef.current;
      lastFetchedKeyRef.current = `${site.id}:${offlineDemoMode}`;
      if (offlineDemoMode) {
        applyCachedOfflineSnapshot(" (Offline Demo Rehearsal)");
        return;
      }
      setIsLoadingForecast(true);
      try {
        const res = await fetch(
          `/api/forecast?lat=${site.lat}&lon=${site.lon}&name=${encodeURIComponent(site.nameEn)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (reqId !== fetchSeqRef.current) return;
          if (Array.isArray(data.hours) && data.hours.length > 0) {
            setForecastHours(data.hours);
            setForecastSource(data.source === "live" ? "live" : "cached-offline");
            setFetchedAt(data.fetchedAt || "");
            setDataSourceLabel(data.dataSource || "Open-Meteo + CAMS");
          }
          if (typeof data.elevationM === "number" && site.id.startsWith("gps-")) {
            setSelectedSite((prev) =>
              prev.id === site.id ? { ...prev, elevationM: data.elevationM } : prev
            );
          }
        }
      } catch {
        if (reqId !== fetchSeqRef.current) return;
        applyCachedOfflineSnapshot();
      } finally {
        if (reqId === fetchSeqRef.current) {
          setIsLoadingForecast(false);
        }
      }
    },
    [offlineDemoMode, applyCachedOfflineSnapshot]
  );

  useEffect(() => {
    if (activeTab !== "forecast") return;
    const key = `${selectedSite.id}:${offlineDemoMode}`;
    if (key !== lastFetchedKeyRef.current) {
      fetchSiteForecast(selectedSite);
    }
  }, [activeTab, selectedSite, offlineDemoMode, fetchSiteForecast]);

  const toggleOfflineDemoMode = () => {
    setOfflineDemoMode((prev) => {
      const next = !prev;
      if (next) {
        fetchSeqRef.current++;
        lastFetchedKeyRef.current = `${selectedSite.id}:true`;
        applyCachedOfflineSnapshot(" (Offline Demo Rehearsal)");
      } else {
        lastFetchedKeyRef.current = "";
      }
      return next;
    });
  };

  const handleSelectSite = (site: AtlasSite) => {
    setSelectedSite(site);
    fetchSiteForecast(site);
  };

  const handleSyncFromAtlas = useCallback(
    (site: AtlasSite, modelId: string, pvKwp: number, batteryKwh: number) => {
      setSelectedSite(site);
      setPlannerModelId(modelId);
      setPlannerPvKwp(pvKwp);
      setPlannerBatteryKwh(batteryKwh);
    },
    []
  );

  const handleProbeCustomGps = (lat: number, lon: number, label: string) => {
    const customSite: AtlasSite = {
      ...ATLAS.sites[0],
      id: `gps-${lat}-${lon}`,
      nameEn: label,
      nameAr: label,
      zone: "Custom GPS",
      zoneAr: "موقع GPS",
      lat,
      lon,
      offGridAnnual8760: undefined,
      dustStats: undefined,
    };
    setSelectedSite(customSite);
    fetchSiteForecast(customSite);
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#111827]">
      {/* CLEAN ADAPTIVE HEADER */}
      <header className="sm:sticky sm:top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E3DC] shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-3">
          <div className="flex items-center justify-between gap-2 w-full lg:w-auto">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              {/* Geometric Dew-Drop + Solar Arc Brand Emblem */}
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#0C2D2B] border border-[#164945] flex items-center justify-center shrink-0 shadow-sm">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4.5 14.5C6 10.2 9 7.8 12 7.8C15 7.8 18 10.2 19.5 14.5"
                    stroke="#D4B483"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                  <path
                    d="M12 4.2C12 4.2 16.5 9.6 16.5 13.6C16.5 16.1 14.48 18.2 12 18.2C9.52 18.2 7.5 16.1 7.5 13.6C7.5 9.6 12 4.2 12 4.2Z"
                    fill="#0F766E"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <circle cx="10.4" cy="13.4" r="1.1" fill="#A7F3D0" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#111827] truncate">
                    NADA <span className="text-[#0F766E] font-semibold">ندى</span>
                  </h1>
                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
                    <span className="w-1 h-1 rounded-full bg-[#0F766E]" />
                    {isAr
                      ? "أطلس مواقع ندى، الطاقة الشمسية والاقتصاد المائي"
                      : "Al Dhafra AWG Siting, Solar Sizing & Economics"}
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-gray-500">
                  {isAr
                    ? "أطلس مواقع الظفرة، تحجيم الطاقة الشمسية والبطاريات بتكلفة متساوية، وتكلفة اللتر السنوية"
                    : "Where to deploy AWGs, equal-CAPEX solar + battery sizing, and true AED/L costs"}
                </p>
              </div>
            </div>

            {/* Compact mobile controls (Live/Offline + Language) */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <button
                onClick={toggleOfflineDemoMode}
                title={
                  isAr
                    ? "تبديل وضع العرض دون اتصال بالاعتماد على لقطة مزيرعة المخزنة"
                    : "Toggle guaranteed offline cached Mezaira'a snapshot for live stage rehearsal"
                }
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition ${
                  offlineDemoMode
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-teal-200 bg-teal-50/80 text-[#0F766E]"
                }`}
              >
                {offlineDemoMode ? (
                  <WifiOff className="w-3 h-3" />
                ) : (
                  <Wifi className="w-3 h-3" />
                )}
                {offlineDemoMode ? (isAr ? "مخزن" : "Offline") : isAr ? "حي" : "Live"}
              </button>

              <button
                onClick={() => setLang((l) => (l === "en" ? "ar" : "en"))}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E5E3DC] bg-white text-[11px] font-medium text-[#111827]"
              >
                <Languages className="w-3 h-3 text-gray-500" />
                {isAr ? "EN" : "عربي"}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <nav className="grid grid-cols-4 lg:flex w-full lg:w-auto items-center bg-[#F4F2EC] border border-[#E5E3DC] rounded-xl p-1 text-[10.5px] sm:text-xs">
              {(
                [
                  ["atlas", isAr ? "١. الأطلس" : "1. Atlas", isAr ? "١. الأطلس" : "1. Deployment Atlas", Compass],
                  ["forecast", isAr ? "٢. الشمس" : "2. Solar", isAr ? "٢. التوقعات" : "2. Forecast & Control", Activity],
                  ["methodology", isAr ? "٣. التحقق" : "3. Proof", isAr ? "٣. التحقق" : "3. Validation", ShieldCheck],
                  ["demo", isAr ? "٤. الفيديو" : "4. Demo", isAr ? "٤. فيديو العرض" : "4. Demo Video", PlayCircle],
                ] as const
              ).map(([tabKey, shortLabel, fullLabel, Icon]) => (
                <button
                  key={tabKey}
                  onClick={() => setActiveTab(tabKey)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg font-medium transition-all whitespace-nowrap ${
                    activeTab === tabKey
                      ? "bg-white text-[#0C2D2B] shadow-sm font-semibold"
                      : "text-gray-600 hover:text-[#111827]"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      activeTab === tabKey ? "text-[#0F766E]" : "text-gray-400"
                    }`}
                  />
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{fullLabel}</span>
                </button>
              ))}
            </nav>

            <div className="hidden lg:flex items-center gap-2 shrink-0">
              <button
                onClick={toggleOfflineDemoMode}
                title={
                  isAr
                    ? "تبديل وضع العرض دون اتصال بالاعتماد على لقطة مزيرعة المخزنة"
                    : "Toggle guaranteed offline cached Mezaira'a snapshot for live stage rehearsal"
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition ${
                  offlineDemoMode
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-teal-200 bg-teal-50/80 text-[#0F766E] hover:bg-teal-50"
                }`}
              >
                {offlineDemoMode ? (
                  <WifiOff className="w-3.5 h-3.5" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                {offlineDemoMode
                  ? isAr
                    ? "وضع عدم الاتصال"
                    : "Offline Demo"
                  : isAr
                  ? "بيانات حية"
                  : "Live API"}
              </button>

              <button
                onClick={() => setLang((l) => (l === "en" ? "ar" : "en"))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E5E3DC] bg-white hover:bg-[#FAF9F6] text-xs font-medium text-[#111827] transition"
              >
                <Languages className="w-3.5 h-3.5 text-gray-500" />
                {isAr ? "EN" : "العربية"}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ACTIVE VIEW */}
      <main className="flex-1">
        {activeTab === "atlas" && (
          <AlDhafraAtlasView
            atlas={ATLAS}
            selectedSiteId={selectedSite.id}
            onSyncSelection={handleSyncFromAtlas}
            onLoadSiteInForecast={(site, modelId, pvKwp, batteryKwh) => {
              setPlannerModelId(modelId);
              setPlannerPvKwp(pvKwp);
              setPlannerBatteryKwh(batteryKwh);
              handleSelectSite(site);
              setActiveTab("forecast");
            }}
            lang={lang}
          />
        )}

        {activeTab === "forecast" && (
          <ForecastWorkspace
            sites={ATLAS.sites}
            selectedSite={selectedSite}
            onSelectSite={handleSelectSite}
            initialModelId={plannerModelId}
            initialPvKwp={plannerPvKwp}
            initialBatteryKwh={plannerBatteryKwh}
            forecastHours={forecastHours}
            forecastSource={forecastSource}
            fetchedAt={fetchedAt}
            dataSourceLabel={dataSourceLabel}
            isLoadingForecast={isLoadingForecast}
            onRefreshForecast={() => fetchSiteForecast(selectedSite)}
            onProbeCustomGps={handleProbeCustomGps}
            lang={lang}
          />
        )}

        {activeTab === "methodology" && <MethodologyView atlas={ATLAS} lang={lang} />}

        {activeTab === "demo" && (
          <DemoVideoView onOpenAtlas={() => setActiveTab("atlas")} lang={lang} />
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#E5E3DC] bg-white px-4 sm:px-6 py-3 text-[11px] text-gray-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            {isAr
              ? "ندى (NADA) • هاكاثون تطوير الظفرة ٢٠٢٦ (مزيرعة، ليوا) • نموذج Open-Meteo (رخصة CC-BY 4.0؛ يتطلب ترخيصاً تجارياً أو بيانات NCM عند التشغيل البلدي)"
              : "NADA (ندى) • Tatweer Hackathon 2026 (Mezaira'a, Liwa) • Open-Meteo Prototype (CC-BY 4.0; Commercial / NCM license for municipal rollout)"}
          </span>
          <span dir="ltr">
            {isAr
              ? "نطاق عدم يقين ±١٥٪ غير معاير مخبرياً • واجهة الأتمتة: GET /api/schedule"
              : "±15% uncalibrated yield uncertainty band • Automation API: GET /api/schedule"}
          </span>
        </div>
      </footer>
    </div>
  );
}
