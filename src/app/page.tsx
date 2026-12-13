"use client";

import React, { useCallback, useEffect, useState } from "react";
import atlasJson from "@/data/alDhafraAtlas.json";
import cachedForecastJson from "@/data/cachedForecast.json";
import type { RawForecastHour } from "@/lib/scheduler";
import type { AtlasDataset, AtlasSite } from "@/lib/types";
import AlDhafraAtlasView from "@/components/AlDhafraAtlasView";
import ForecastWorkspace from "@/components/ForecastWorkspace";
import MethodologyView from "@/components/MethodologyView";

const ATLAS = atlasJson as AtlasDataset;

type ActiveTab = "atlas" | "forecast" | "methodology";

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
          if (Array.isArray(data.hours) && data.hours.length > 0) {
            setForecastHours(data.hours);
            setForecastSource(data.source === "live" ? "live" : "cached-offline");
            setFetchedAt(data.fetchedAt || "");
            setDataSourceLabel(data.dataSource || "Open-Meteo + CAMS");
          }
        }
      } catch {
        applyCachedOfflineSnapshot();
      } finally {
        setIsLoadingForecast(false);
      }
    },
    [offlineDemoMode, applyCachedOfflineSnapshot]
  );

  useEffect(() => {
    fetchSiteForecast(selectedSite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineDemoMode]);

  const toggleOfflineDemoMode = () => {
    setOfflineDemoMode((prev) => {
      const next = !prev;
      if (next) {
        applyCachedOfflineSnapshot(" (Offline Demo Rehearsal)");
      }
      return next;
    });
  };

  const handleSelectSite = (site: AtlasSite) => {
    setSelectedSite(site);
    fetchSiteForecast(site);
  };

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
    };
    setSelectedSite(customSite);
    fetchSiteForecast(customSite);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#111827]">
      {/* CLEAN ADAPTIVE HEADER */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#E5E3DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#0F766E] text-white font-bold flex items-center justify-center text-sm shrink-0">
              ن
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#111827]">
                  NADA <span className="text-[#0F766E] font-semibold">ندى</span>
                </h1>
                <span className="hidden sm:inline-block text-[11px] font-medium text-gray-500">
                  Track 1: Ma Hawa Environment Award • Al Dhafra
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                {isAr
                  ? "تخطيط نشر وحدات ماء الهوا، توازن الطاقة الشمسية، والتحكم الآلي بالجدولة"
                  : "AWG Deployment Atlas, Solar-Battery Sizer & Dust-Safe Automation"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex items-center bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-0.5 text-xs">
              {(
                [
                  ["atlas", isAr ? "١. التخطيط والأطلس" : "1. Deployment Atlas"],
                  ["forecast", isAr ? "٢. التوقعات والطاقة الشمسية" : "2. Forecast, Solar & Control"],
                  ["methodology", isAr ? "٣. التحقق والمنهجية" : "3. Validation & Methods"],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  onClick={() => setActiveTab(tabKey)}
                  className={`px-3 py-1.5 rounded-md font-medium transition whitespace-nowrap ${
                    activeTab === tabKey
                      ? "bg-white text-[#111827] shadow-sm"
                      : "text-gray-600 hover:text-[#111827]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            <button
              onClick={toggleOfflineDemoMode}
              title="Toggle guaranteed offline cached Mezaira'a snapshot for live stage rehearsal"
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                offlineDemoMode
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-teal-200 bg-teal-50/70 text-[#0F766E] hover:bg-teal-50"
              }`}
            >
              {offlineDemoMode
                ? isAr
                  ? "وضع عدم الاتصال (تجريبي)"
                  : "Offline Demo"
                : isAr
                ? "بيانات حية"
                : "Live API"}
            </button>

            <button
              onClick={() => setLang((l) => (l === "en" ? "ar" : "en"))}
              className="px-3 py-1.5 rounded-lg border border-[#E5E3DC] bg-white hover:bg-[#FAF9F6] text-xs font-medium text-[#111827] transition"
            >
              {isAr ? "English" : "العربية"}
            </button>
          </div>
        </div>
      </header>

      {/* ACTIVE VIEW */}
      <main className="flex-1">
        {activeTab === "atlas" && (
          <AlDhafraAtlasView
            atlas={ATLAS}
            selectedSiteId={selectedSite.id}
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
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#E5E3DC] bg-white px-4 sm:px-6 py-3 text-[11px] text-gray-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            NADA (ندى) • Tatweer Hackathon 2026 (Mezaira&apos;a, Liwa) • Open-Meteo Prototype (CC-BY 4.0; Commercial / NCM license for municipal rollout)
          </span>
          <span>
            ±15% uncalibrated yield uncertainty band • Automation API: GET /api/schedule
          </span>
        </div>
      </footer>
    </div>
  );
}
