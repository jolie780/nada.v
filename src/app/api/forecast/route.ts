import { NextRequest, NextResponse } from "next/server";
import cachedForecast from "@/data/cachedForecast.json";
import type { RawForecastHour } from "@/lib/scheduler";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawLat = parseFloat(searchParams.get("lat") || "23.1435");
  const rawLon = parseFloat(searchParams.get("lon") || "53.7881");
  const name = searchParams.get("name") || "Al Dhafra Site";

  const lat = Number.isFinite(rawLat) ? Math.max(22.4, Math.min(25.0, rawLat)) : 23.1435;
  const lon = Number.isFinite(rawLon) ? Math.max(51.4, Math.min(55.0, rawLon)) : 53.7881;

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
      fetch(wxUrl, { signal: AbortSignal.timeout(5000), cache: "no-store" }),
      fetch(aqUrl, { signal: AbortSignal.timeout(5000), cache: "no-store" }),
      fetch(elevUrl, { signal: AbortSignal.timeout(5000), cache: "no-store" }),
    ]);

    if (!wxRes.ok || !aqRes.ok) {
      throw new Error(`Upstream HTTP ${wxRes.status}/${aqRes.status}`);
    }

    const wxJson = await wxRes.json();
    const aqJson = await aqRes.json();
    const elevJson = elevRes.ok ? await elevRes.json() : null;

    const elevationM =
      elevJson && Array.isArray(elevJson.elevation) && typeof elevJson.elevation[0] === "number"
        ? Math.round(elevJson.elevation[0] * 10) / 10
        : cachedForecast.elevationM;

    const times: string[] = wxJson?.hourly?.time ?? [];
    const temps: Array<number | null> = wxJson?.hourly?.temperature_2m ?? [];
    const rhs: Array<number | null> = wxJson?.hourly?.relative_humidity_2m ?? [];
    const dps: Array<number | null> = wxJson?.hourly?.dew_point_2m ?? [];
    const solars: Array<number | null> = wxJson?.hourly?.shortwave_radiation ?? [];
    const pm10s: Array<number | null> = aqJson?.hourly?.pm10 ?? [];
    const pm25s: Array<number | null> = aqJson?.hourly?.pm2_5 ?? [];
    const dusts: Array<number | null> = aqJson?.hourly?.dust ?? [];

    const nowDubaiIso = new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 13) + ":00";
    const rawIdx = times.findIndex((t) => t >= nowDubaiIso);
    const startIdx = rawIdx >= 0 ? Math.min(rawIdx, Math.max(0, times.length - 48)) : 0;

    const hours: RawForecastHour[] = times.slice(startIdx, startIdx + 48).map((t, offset) => {
      const i = startIdx + offset;
      return {
        time: t,
        tempC: Math.round((temps[i] ?? 25) * 10) / 10,
        rhPct: Math.round((rhs[i] ?? 50) * 10) / 10,
        dewPointC: Math.round((dps[i] ?? 12) * 10) / 10,
        solarWm2: Math.round((solars[i] ?? 0) * 10) / 10,
        pm10: Math.round((pm10s[i] ?? 0) * 10) / 10,
        pm25: Math.round((pm25s[i] ?? 0) * 10) / 10,
        dust: Math.round((dusts[i] ?? 0) * 10) / 10,
      };
    });

    if (hours.length === 0) {
      throw new Error("Empty hourly forecast");
    }

    return NextResponse.json({
      source: "live",
      siteName: name,
      lat,
      lon,
      elevationM,
      fetchedAt: new Date().toISOString(),
      dataSource: "Live Open-Meteo Weather + Solar & CAMS Air Quality API (Asia/Dubai)",
      hours,
    });
  } catch {
    return NextResponse.json({
      source: "cached-offline",
      siteName: cachedForecast.siteNameEn,
      lat: cachedForecast.lat,
      lon: cachedForecast.lon,
      elevationM: cachedForecast.elevationM,
      fetchedAt: cachedForecast.fetchedAt,
      dataSource: cachedForecast.dataSource,
      hours: cachedForecast.hours,
    });
  }
}
