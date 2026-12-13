"""
NADA (ندى) — Real Al Dhafra Historical Atlas & Cached Offline Forecast Fetcher
Fetches 100% real data from Open-Meteo (CC-BY 4.0):
  1. Copernicus GLO-30 elevation for 20 real Al Dhafra settlements/landmarks.
  2. Full-year 2025 hourly ERA5 meteorological archive (8,760 hours per site:
     temperature_2m, relative_humidity_2m, dew_point_2m) batched via Open-Meteo Archive API.
  3. Live 48-hour forecast + CAMS air quality (pm10, pm2_5, dust) for Mezaira'a, Liwa
     stored as an explicit offline fallback snapshot (src/data/cachedForecast.json).
"""

from __future__ import annotations
import json
import math
import time
import urllib.request
from pathlib import Path

LOCATIONS = [
    {"id": "mezairaa", "nameEn": "Mezaira'a (Liwa Oasis)", "nameAr": "مزيرعة (واحة ليوا)", "zone": "Oasis", "zoneAr": "واحة", "lat": 23.1435, "lon": 53.7881},
    {"id": "madinat-zayed", "nameEn": "Madinat Zayed", "nameAr": "مدينة زايد", "zone": "Inland", "zoneAr": "داخلي", "lat": 23.6519, "lon": 53.7141},
    {"id": "ruwais", "nameEn": "Al Dhannah (Ruwais)", "nameAr": "الظنة (الرويس)", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.1103, "lon": 52.7306},
    {"id": "dalma", "nameEn": "Dalma Island", "nameAr": "جزيرة دلما", "zone": "Island", "zoneAr": "جزيرة", "lat": 24.4950, "lon": 52.3130},
    {"id": "al-mirfa", "nameEn": "Al Mirfa", "nameAr": "المرفأ", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.0981, "lon": 53.4906},
    {"id": "al-sila", "nameEn": "Al Sila", "nameAr": "السلع", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.0600, "lon": 51.7700},
    {"id": "ghayathi", "nameEn": "Ghayathi", "nameAr": "غياثي", "zone": "Inland", "zoneAr": "داخلي", "lat": 23.8425, "lon": 52.8100},
    {"id": "tal-moreeb", "nameEn": "Tal Moreeb (Liwa South)", "nameAr": "تل مرعب (جنوب ليوا)", "zone": "Deep Desert", "zoneAr": "صحراء عميقة", "lat": 22.9805, "lon": 53.7866},
    {"id": "hameem", "nameEn": "Hameem", "nameAr": "حميم", "zone": "Oasis", "zoneAr": "واحة", "lat": 22.9760, "lon": 54.3030},
    {"id": "arada", "nameEn": "Arada", "nameAr": "عرادة", "zone": "Oasis", "zoneAr": "واحة", "lat": 22.9750, "lon": 53.4100},
    {"id": "habshan", "nameEn": "Habshan", "nameAr": "حبشان", "zone": "Inland", "zoneAr": "داخلي", "lat": 23.8167, "lon": 53.6167},
    {"id": "tarif", "nameEn": "Tarif", "nameAr": "طريف", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.0500, "lon": 53.7667},
    {"id": "barakah", "nameEn": "Barakah", "nameAr": "براكة", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 23.9690, "lon": 52.2360},
    {"id": "shuweihat", "nameEn": "Shuweihat", "nameAr": "الشويهات", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.1620, "lon": 52.5730},
    {"id": "bida-al-mutawaa", "nameEn": "Bida Al Mutawaa", "nameAr": "بدع المطاوعة", "zone": "Inland", "zoneAr": "داخلي", "lat": 23.9500, "lon": 52.5330},
    {"id": "qasr-al-sarab", "nameEn": "Qasr Al Sarab", "nameAr": "قصر السراب", "zone": "Deep Desert", "zoneAr": "صحراء عميقة", "lat": 22.9050, "lon": 54.3240},
    {"id": "bu-hasa", "nameEn": "Bu Hasa", "nameAr": "بو حصا", "zone": "Inland", "zoneAr": "داخلي", "lat": 23.5950, "lon": 53.3680},
    {"id": "shah", "nameEn": "Shah", "nameAr": "شاه", "zone": "Deep Desert", "zoneAr": "صحراء عميقة", "lat": 22.8600, "lon": 53.9200},
    {"id": "al-humrah", "nameEn": "Al Humrah", "nameAr": "الحمرة", "zone": "Coastal", "zoneAr": "ساحلي", "lat": 24.0400, "lon": 52.4500},
    {"id": "liwa-west", "nameEn": "Umm Al Hosn (Liwa West)", "nameAr": "أم الحصن (غرب ليوا)", "zone": "Oasis", "zoneAr": "واحة", "lat": 23.0800, "lon": 53.4800},
]

# Psychrometric constants matching src/lib/psychrometrics.ts identically
COIL_TEMP_C = 2.5
GEN_M1_RATED_L_PER_DAY = 220.0
GEN_M1_MIN_TEMP_C = 15.0
GEN_M1_MIN_RH_PCT = 20.0
RATED_SEC_KWH_PER_L = 0.20  # 5.0 L/kWh at 30C, 80% RH


def barometric_pressure_kpa(elev_m: float) -> float:
    return 101.325 * math.pow(1.0 - 2.25577e-5 * max(0.0, elev_m), 5.25588)


def sat_vapor_pressure_kpa(temp_c: float) -> float:
    return 0.61078 * math.exp((17.2694 * temp_c) / (temp_c + 237.3))


def dew_point_c(temp_c: float, rh_pct: float) -> float:
    rh = max(1.0, min(100.0, rh_pct))
    gamma = math.log(rh / 100.0) + (17.2694 * temp_c) / (temp_c + 237.3)
    return (237.3 * gamma) / (17.2694 - gamma)


def humidity_ratio(temp_c: float, rh_pct: float, p_kpa: float) -> float:
    e = (max(0.0, min(100.0, rh_pct)) / 100.0) * sat_vapor_pressure_kpa(temp_c)
    return 0.621945 * e / max(1.0, p_kpa - e)


def moist_enthalpy(temp_c: float, w: float) -> float:
    return 1.006 * temp_c + w * (2501.0 + 1.86 * temp_c)


# Reference point: 30C, 80% RH, 0m elevation
P_REF = barometric_pressure_kpa(0.0)
W_REF_IN = humidity_ratio(30.0, 80.0, P_REF)
W_REF_COIL = humidity_ratio(COIL_TEMP_C, 100.0, P_REF)
H_REF_IN = moist_enthalpy(30.0, W_REF_IN)
H_REF_COIL = moist_enthalpy(COIL_TEMP_C, W_REF_COIL)
DW_REF = W_REF_IN - W_REF_COIL
DH_DW_REF = (H_REF_IN - H_REF_COIL) / DW_REF


def hourly_gen_m1(temp_c: float, rh_pct: float, elev_m: float) -> tuple[bool, float, float]:
    td = dew_point_c(temp_c, rh_pct)
    if temp_c < GEN_M1_MIN_TEMP_C or rh_pct < GEN_M1_MIN_RH_PCT or td <= COIL_TEMP_C + 0.5:
        return False, 0.0, 0.0

    p_kpa = barometric_pressure_kpa(elev_m)
    w_in = humidity_ratio(temp_c, rh_pct, p_kpa)
    w_coil = humidity_ratio(COIL_TEMP_C, 100.0, p_kpa)
    dw = w_in - w_coil
    if dw <= 0.0003:
        return False, 0.0, 0.0

    h_in = moist_enthalpy(temp_c, w_in)
    h_coil = moist_enthalpy(COIL_TEMP_C, w_coil)
    dh = h_in - h_coil
    if dh <= 0.0:
        return False, 0.0, 0.0

    rated_l_hr = GEN_M1_RATED_L_PER_DAY / 24.0
    l_hr = min(rated_l_hr * 1.25, rated_l_hr * (dw / DW_REF))
    sec = RATED_SEC_KWH_PER_L * ((dh / dw) / DH_DW_REF)
    sec = max(0.14, min(1.20, sec))
    kwh_hr = l_hr * sec
    return True, l_hr, kwh_hr


def fetch_json(url: str) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": "NADA-Tatweer-2026/1.0"})
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    out_dir = Path(__file__).resolve().parent.parent / "src" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Batch elevation fetch for all 20 coordinates
    lats = ",".join(str(loc["lat"]) for loc in LOCATIONS)
    lons = ",".join(str(loc["lon"]) for loc in LOCATIONS)
    elev_resp = fetch_json(f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}")
    elevations = elev_resp.get("elevation", [100.0] * len(LOCATIONS))

    # 2. Fetch full-year 2025 ERA5 archive in batches of 5 locations
    atlas_sites = []
    for start in range(0, len(LOCATIONS), 5):
        batch = LOCATIONS[start : start + 5]
        b_lats = ",".join(str(loc["lat"]) for loc in batch)
        b_lons = ",".join(str(loc["lon"]) for loc in batch)
        arch_url = (
            f"https://archive-api.open-meteo.com/v1/archive?"
            f"latitude={b_lats}&longitude={b_lons}&start_date=2025-01-01&end_date=2025-12-31"
            f"&hourly=temperature_2m,relative_humidity_2m,dew_point_2m"
            f"&timezone=Asia%2FDubai"
        )
        print(f"Fetching 2025 ERA5 hourly archive batch {start // 5 + 1}/4...")
        payload = fetch_json(arch_url)
        if isinstance(payload, dict):
            payload = [payload]

        for idx_in_batch, site_payload in enumerate(payload):
            loc = batch[idx_in_batch]
            elev_m = round(float(elevations[start + idx_in_batch]), 1)
            hourly = site_payload["hourly"]
            times = hourly["time"]
            temps = hourly["temperature_2m"]
            rhs = hourly["relative_humidity_2m"]

            # Monthly buckets 1..12
            m_days: dict[int, set[str]] = {m: set() for m in range(1, 13)}
            m_liters = {m: 0.0 for m in range(1, 13)}
            m_kwh = {m: 0.0 for m in range(1, 13)}
            m_rh_sum = {m: 0.0 for m in range(1, 13)}
            m_t_sum = {m: 0.0 for m in range(1, 13)}
            m_cnt = {m: 0 for m in range(1, 13)}
            m_elig = {m: 0 for m in range(1, 13)}
            m_night_rh: dict[int, list[float]] = {m: [] for m in range(1, 13)}

            for t_str, temp_c, rh_pct in zip(times, temps, rhs):
                if temp_c is None or rh_pct is None:
                    continue
                month = int(t_str[5:7])
                day_key = t_str[:10]
                hour = int(t_str[11:13])

                m_days[month].add(day_key)
                m_rh_sum[month] += rh_pct
                m_t_sum[month] += temp_c
                m_cnt[month] += 1
                if hour < 7 or hour >= 22:
                    m_night_rh[month].append(rh_pct)

                elig, l_hr, kwh_hr = hourly_gen_m1(temp_c, rh_pct, elev_m)
                if elig:
                    m_elig[month] += 1
                    m_liters[month] += l_hr
                    m_kwh[month] += kwh_hr

            monthly = []
            annual_liters = 0.0
            annual_kwh = 0.0
            annual_elig = 0
            annual_rh_sum = 0.0
            annual_cnt = 0

            for m in range(1, 13):
                n_days = max(1, len(m_days[m]))
                cnt = max(1, m_cnt[m])
                avg_daily_l = m_liters[m] / n_days
                avg_l_kwh = (m_liters[m] / m_kwh[m]) if m_kwh[m] > 0 else 0.0
                mean_rh = m_rh_sum[m] / cnt
                mean_t = m_t_sum[m] / cnt
                n_rhs = sorted(m_night_rh[m])
                p90_night_rh = n_rhs[int(0.9 * len(n_rhs))] if n_rhs else mean_rh
                elig_hrs_day = m_elig[m] / n_days

                monthly.append(
                    {
                        "month": m,
                        "avgDailyLiters": round(avg_daily_l, 1),
                        "avgLitersPerKwh": round(avg_l_kwh, 2),
                        "meanRhPct": round(mean_rh, 1),
                        "meanTempC": round(mean_t, 1),
                        "peakNightRhPct": round(p90_night_rh, 1),
                        "eligibleHoursPerDay": round(elig_hrs_day, 1),
                    }
                )
                annual_liters += m_liters[m]
                annual_kwh += m_kwh[m]
                annual_elig += m_elig[m]
                annual_rh_sum += m_rh_sum[m]
                annual_cnt += m_cnt[m]

            atlas_sites.append(
                {
                    **loc,
                    "elevationM": elev_m,
                    "annualAvgDailyLiters": round(annual_liters / 365.0, 1),
                    "annualTotalLitersGenM1": round(annual_liters),
                    "annualAvgLitersPerKwh": round(annual_liters / annual_kwh, 2) if annual_kwh > 0 else 0.0,
                    "annualMeanRhPct": round(annual_rh_sum / max(1, annual_cnt), 1),
                    "annualEligibleHoursPerDay": round(annual_elig / 365.0, 1),
                    "monthly": monthly,
                }
            )
            print(
                f"  -> {loc['id']}: elev={elev_m}m, avgDaily={round(annual_liters/365.0,1)} L/d, avgEff={round(annual_liters/annual_kwh,2) if annual_kwh>0 else 0} L/kWh"
            )
        time.sleep(0.8)

    atlas_out = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S+04:00"),
        "year": 2025,
        "referenceModel": "GEN-M1 (220 L/day rated @ 30C 80% RH, cutoff T>=15C RH>=20%)",
        "dataSource": "Open-Meteo ERA5 Reanalysis (8,760h/site, 2025) & Copernicus GLO-30 DEM (CC-BY 4.0)",
        "sites": atlas_sites,
    }
    (out_dir / "alDhafraAtlas.json").write_text(
        json.dumps(atlas_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 3. Fetch real 48-hour live forecast + CAMS air quality for Mezaira'a (offline fallback snapshot)
    print("Fetching 48-hour forecast & CAMS PM10/PM2.5 snapshot for Mezaira'a...")
    wx_url = (
        "https://api.open-meteo.com/v1/forecast?"
        "latitude=23.1435&longitude=53.7881"
        "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m"
        "&forecast_days=2&timezone=Asia%2FDubai"
    )
    aq_url = (
        "https://air-quality-api.open-meteo.com/v1/air-quality?"
        "latitude=23.1435&longitude=53.7881"
        "&hourly=pm10,pm2_5,dust"
        "&forecast_days=2&timezone=Asia%2FDubai"
    )
    wx = fetch_json(wx_url)["hourly"]
    aq = fetch_json(aq_url)["hourly"]

    hours = []
    for i, t_str in enumerate(wx["time"][:48]):
        hours.append(
            {
                "time": t_str,
                "tempC": round(float(wx["temperature_2m"][i]), 1),
                "rhPct": round(float(wx["relative_humidity_2m"][i]), 1),
                "dewPointC": round(float(wx["dew_point_2m"][i]), 1),
                "pm10": round(float(aq["pm10"][i]), 1) if aq["pm10"][i] is not None else 0.0,
                "pm25": round(float(aq["pm2_5"][i]), 1) if aq["pm2_5"][i] is not None else 0.0,
                "dust": round(float(aq["dust"][i]), 1) if aq["dust"][i] is not None else 0.0,
            }
        )

    cached_out = {
        "siteId": "mezairaa",
        "siteNameEn": "Mezaira'a (Liwa Oasis)",
        "lat": 23.1435,
        "lon": 53.7881,
        "elevationM": atlas_sites[0]["elevationM"],
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S+04:00"),
        "dataSource": "Open-Meteo Weather Forecast + CAMS Air Quality API (Cached Snapshot)",
        "hours": hours,
    }
    (out_dir / "cachedForecast.json").write_text(
        json.dumps(cached_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Successfully wrote alDhafraAtlas.json ({len(atlas_sites)} sites) & cachedForecast.json ({len(hours)}h).")


if __name__ == "__main__":
    main()
