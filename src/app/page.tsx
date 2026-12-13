"use client";

import React, { useCallback, useEffect, useState } from "react";
import atlasJson from "@/data/alDhafraAtlas.json";
import cachedForecastJson from "@/data/cachedForecast.json";
import type { RawForecastHour } from "@/lib/scheduler";
import type { AtlasDataset, AtlasSite } from "@/lib/types";
import ForecastWorkspace from "@/components/ForecastWorkspace";
import AlDhafraAtlasView from "@/components/AlDhafraAtlasView";
import MethodologyView from "@/components/MethodologyView";

const ATLAS = atlasJson as AtlasDataset;

type ActiveTab = "forecast" | "atlas" | "methodology";

export default function NadaAppPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("forecast");
  const [lang, setLang] = useState<"en" | "ar">("en");
  const [selectedSite, setSelectedSite] = useState<AtlasSite>(ATLAS.sites[0]);

  const [forecastHours, setForecastHours] = useState<RawForecastHour[]>(
    cachedForecastJson.hours as RawForecastHour[]
  );
  const [forecastSource, setForecastSource] = useState<"live" | "cached-offline">("cached-offline");
  const [fetchedAt, setFetchedAt] = useState<string>(cachedForecastJson.fetchedAt);
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    cachedForecastJson.dataSource
  );
  const [isLoadingForecast, setIsLoadingForecast] = useState<boolean>(false);

  const isAr = lang === "ar";

  const fetchSiteForecast = useCallback(async (site: AtlasSite) => {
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
      // Keep cached Mezaira'a snapshot safely
    } finally {
      setIsLoadingForecast(false);
    }
  }, []);

  // Automatically load live forecast for Mezaira'a on initial mount
  useEffect(() => {
    fetchSiteForecast(ATLAS.sites[0]);
  }, [fetchSiteForecast]);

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
      {/* CLEAN ADAPTIVE EDITORIAL HEADER (ZERO OVERLAP) */}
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
                  ? "متنبئ حصاد المياه الجوية الذكي وجدولة حماية الفلاتر من الغبار"
                  : "Atmospheric Water Yield Forecaster & Dust-Safe Run Scheduler"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex items-center bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-0.5 text-xs">
              {(
                [
                  ["forecast", isAr ? "التوقعات والجدولة" : "Forecast & Schedule"],
                  ["atlas", isAr ? "أطلس الظفرة (٢٠ مدينة)" : "Al Dhafra Atlas"],
                  ["methodology", isAr ? "المنهجية والمصادر" : "Methodology"],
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
        {activeTab === "forecast" && (
          <ForecastWorkspace
            sites={ATLAS.sites}
            selectedSite={selectedSite}
            onSelectSite={handleSelectSite}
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

        {activeTab === "atlas" && (
          <AlDhafraAtlasView
            atlas={ATLAS}
            selectedSiteId={selectedSite.id}
            onLoadSiteInForecast={(site) => {
              handleSelectSite(site);
              setActiveTab("forecast");
            }}
            lang={lang}
          />
        )}

        {activeTab === "methodology" && <MethodologyView lang={lang} />}
      </main>

      {/* TRANSPARENT ATTRIBUTION FOOTER */}
      <footer className="border-t border-[#E5E3DC] bg-white px-4 sm:px-6 py-3 text-[11px] text-gray-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            NADA (ندى) • Tatweer Hackathon 2026 (Mezaira&apos;a, Liwa) • Built with real Open-Meteo, ERA5 &amp; CAMS data (CC-BY 4.0)
          </span>
          <span>
            Compatible with Ma Hawa / Baynunah AWG specs (GENNY, GEN-M1, GEN-M PRO, GEN-L)
          </span>
        </div>
      </footer>
    </div>
  );
}
