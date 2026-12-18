import { NextRequest, NextResponse } from "next/server";
import cachedForecast from "@/data/cachedForecast.json";
import { getAwgModel } from "@/lib/awgModels";
import { buildSmartRelayPayload } from "@/lib/automationExport";
import { runOptimalAwgSchedule, type RawForecastHour } from "@/lib/scheduler";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawLat = parseFloat(searchParams.get("lat") || "23.1435");
  const rawLon = parseFloat(searchParams.get("lon") || "53.7881");
  const modelId = searchParams.get("model") || "gen-m1";
  const model = getAwgModel(modelId);
  const rawBudget = parseFloat(
    searchParams.get("budget") || String(model.recommendedDailyEnergyKwh)
  );
  const rawPm10 = parseFloat(searchParams.get("pm10") || "150");
  const name = searchParams.get("name") || "Al Dhafra Site";

  const lat = Number.isFinite(rawLat) ? Math.max(22.4, Math.min(25.0, rawLat)) : 23.1435;
  const lon = Number.isFinite(rawLon) ? Math.max(51.4, Math.min(55.0, rawLon)) : 53.7881;
  const budgetKwh = Number.isFinite(rawBudget) ? Math.max(0.5, rawBudget) : model.recommendedDailyEnergyKwh;
  const pm10Threshold = Number.isFinite(rawPm10) ? Math.max(20, rawPm10) : 150;

  let hours: RawForecastHour[] = cachedForecast.hours as RawForecastHour[];
  let elevationM = cachedForecast.elevationM;
  let source: "live" | "cached-offline" = "cached-offline";

  try {
    const wxUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,shortwave_radiation` +
      `&forecast_days=3&timezone=Asia%2FDubai`;
    const aqUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&hourly=pm10,pm2_5,dust` +
      `&forecast_days=3&timezone=Asia%2FDubai`;
    const elevUrl = `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`;

    const [wxRes, aqRes, elevRes] = await Promise.all([
      fetch(wxUrl, { signal: AbortSignal.timeout(4500), cache: "no-store" }),
      fetch(aqUrl, { signal: AbortSignal.timeout(4500), cache: "no-store" }),
      fetch(elevUrl, { signal: AbortSignal.timeout(4500), cache: "no-store" }),
    ]);

    if (wxRes.ok && aqRes.ok) {
      const wxJson = await wxRes.json();
      const aqJson = await aqRes.json();
      const elevJson = elevRes.ok ? await elevRes.json() : null;
      if (elevJson?.elevation?.[0] !== undefined) {
        elevationM = Math.round(elevJson.elevation[0] * 10) / 10;
      }
      const times: string[] = wxJson?.hourly?.time ?? [];
      if (times.length > 0) {
        const nowDubaiIso =
          new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 13) + ":00";
        const rawIdx = times.findIndex((t) => t >= nowDubaiIso);
        const startIdx = rawIdx >= 0 ? Math.min(rawIdx, Math.max(0, times.length - 48)) : 0;

        hours = times.slice(startIdx, startIdx + 48).map((t, offset) => {
          const i = startIdx + offset;
          return {
            time: t,
            tempC: Math.round((wxJson.hourly.temperature_2m[i] ?? 25) * 10) / 10,
            rhPct: Math.round((wxJson.hourly.relative_humidity_2m[i] ?? 50) * 10) / 10,
            dewPointC: Math.round((wxJson.hourly.dew_point_2m[i] ?? 12) * 10) / 10,
            solarWm2: Math.round((wxJson.hourly.shortwave_radiation?.[i] ?? 0) * 10) / 10,
            pm10: Math.round((aqJson.hourly.pm10?.[i] ?? 0) * 10) / 10,
            pm25: Math.round((aqJson.hourly.pm2_5?.[i] ?? 0) * 10) / 10,
            dust: Math.round((aqJson.hourly.dust?.[i] ?? 0) * 10) / 10,
          };
        });
        source = "live";
      }
    }
  } catch {
    // Graceful cached fallback
  }

  const sched = runOptimalAwgSchedule(hours, elevationM, model, budgetKwh, pm10Threshold);
  const relayPayload = buildSmartRelayPayload(name, lat, lon, model, pm10Threshold, sched);

  return NextResponse.json({
    source,
    ...(source === "cached-offline"
      ? {
          fallbackNotice:
            "Upstream live forecast unavailable; schedule computed from bundled Mezaira'a cached snapshot.",
        }
      : {}),
    ...relayPayload,
    smartSummary: sched.smart,
    fixedNightTimerComparison: sched.fixedNightTimer,
    equalEnergyComparison: sched.naiveEqualEnergy,
  });
}
