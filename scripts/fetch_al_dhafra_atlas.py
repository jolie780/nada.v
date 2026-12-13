"""
NADA (ندى) — Real Al Dhafra Solar-Psychrometric Atlas & 365-Day Backtest Pipeline
Fetches 100% real data from Open-Meteo (CC-BY 4.0):
  1. Copernicus GLO-30 elevation for 20 real Al Dhafra settlements/landmarks.
  2. Full-year 2025 hourly ERA5 meteorological archive (8,760 hours/site):
     temperature_2m, relative_humidity_2m, dew_point_2m, and shortwave_radiation (W/m2).
  3. Computes monthly yields (with smooth ramp derating), Daytime vs Nighttime RH phase
     mismatch, Peak Sun Hours, and a 365-day Equal-Energy (20 kWh/day) Backtest comparing
     Oracle vs. NADA Day-Ahead (sigma_T=1.5C, sigma_RH=7%) vs. Naive Daytime Solar Dispatch.
  4. Saves live 48h forecast + CAMS air quality + solar snapshot for Mezaira'a (cachedForecast.json).
"""

from __future__ import annotations
import json
import math
import random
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

COIL_TEMP_C = 2.5
GEN_M1_RATED_L_PER_DAY = 220.0
GEN_M1_MIN_TEMP_C = 15.0
GEN_M1_MIN_RH_PCT = 20.0
RATED_SEC_KWH_PER_L = 0.20  # 5.0 L/kWh at 30C, 80% RH
EQUAL_ENERGY_BUDGET_KWH_DAY = 20.0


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


P_REF = barometric_pressure_kpa(0.0)
W_REF_IN = humidity_ratio(30.0, 80.0, P_REF)
W_REF_COIL = humidity_ratio(COIL_TEMP_C, 100.0, P_REF)
H_REF_IN = moist_enthalpy(30.0, W_REF_IN)
H_REF_COIL = moist_enthalpy(COIL_TEMP_C, W_REF_COIL)
DW_REF = W_REF_IN - W_REF_COIL
DH_DW_REF = (H_REF_IN - H_REF_COIL) / DW_REF


def hourly_gen_m1(temp_c: float, rh_pct: float, elev_m: float) -> tuple[bool, float, float, float]:
    """Returns (eligible, liters_per_hr, kwh_per_hr, liters_per_kwh) with smooth cutoff ramp."""
    td = dew_point_c(temp_c, rh_pct)
    if temp_c < GEN_M1_MIN_TEMP_C or rh_pct < GEN_M1_MIN_RH_PCT or td <= COIL_TEMP_C + 0.5:
        return False, 0.0, 0.0, 0.0

    p_kpa = barometric_pressure_kpa(elev_m)
    w_in = humidity_ratio(temp_c, rh_pct, p_kpa)
    w_coil = humidity_ratio(COIL_TEMP_C, 100.0, p_kpa)
    dw = w_in - w_coil
    if dw <= 0.0003:
        return False, 0.0, 0.0, 0.0

    h_in = moist_enthalpy(temp_c, w_in)
    h_coil = moist_enthalpy(COIL_TEMP_C, w_coil)
    dh = max(0.1, h_in - h_coil)

    # Smooth ramp derating over first 3C above minTemp and first 5% above minRH
    temp_ramp = min(1.0, 0.55 + 0.45 * ((temp_c - GEN_M1_MIN_TEMP_C) / 3.0))
    rh_ramp = min(1.0, 0.60 + 0.40 * ((rh_pct - GEN_M1_MIN_RH_PCT) / 5.0))
    ramp = temp_ramp * rh_ramp

    rated_l_hr = GEN_M1_RATED_L_PER_DAY / 24.0
    l_hr = min(rated_l_hr * 1.25, rated_l_hr * (dw / DW_REF) * ramp)
    sec = RATED_SEC_KWH_PER_L * ((dh / dw) / DH_DW_REF) / (0.85 + 0.15 * ramp)
    sec = max(0.14, min(1.25, sec))
    kwh_hr = l_hr * sec
    l_per_kwh = l_hr / kwh_hr if kwh_hr > 0 else 0.0
    return True, l_hr, kwh_hr, l_per_kwh


def run_daily_knapsack_realized(
    ranked_indices: list[int],
    actual_perf: list[tuple[bool, float, float, float]],
    budget_kwh: float,
) -> float:
    """Allocates budget_kwh across hours in `ranked_indices` order and returns realized liters."""
    rem = budget_kwh
    total_l = 0.0
    for idx in ranked_indices:
        if rem <= 0.001:
            break
        elig, l_hr, kwh_hr, _ = actual_perf[idx]
        if not elig or kwh_hr <= 0.0:
            continue
        if kwh_hr <= rem:
            total_l += l_hr
            rem -= kwh_hr
        else:
            frac = rem / kwh_hr
            total_l += l_hr * frac
            rem = 0.0
    return total_l


def fetch_json(url: str) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": "NADA-Tatweer-2026/2.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    out_dir = Path(__file__).resolve().parent.parent / "src" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Batch elevation fetch
    lats = ",".join(str(loc["lat"]) for loc in LOCATIONS)
    lons = ",".join(str(loc["lon"]) for loc in LOCATIONS)
    elev_resp = fetch_json(f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}")
    elevations = elev_resp.get("elevation", [100.0] * len(LOCATIONS))

    # 2. Fetch full-year 2025 ERA5 archive + shortwave_radiation in batches of 4
    atlas_sites = []
    mezairaa_truth_daily: dict[str, list[tuple[int, float, float]]] = {}
    mezairaa_elev_m = 135.0
    for start in range(0, len(LOCATIONS), 4):
        batch = LOCATIONS[start : start + 4]
        b_lats = ",".join(str(loc["lat"]) for loc in batch)
        b_lons = ",".join(str(loc["lon"]) for loc in batch)
        arch_url = (
            f"https://archive-api.open-meteo.com/v1/archive?"
            f"latitude={b_lats}&longitude={b_lons}&start_date=2025-01-01&end_date=2025-12-31"
            f"&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,shortwave_radiation"
            f"&timezone=Asia%2FDubai"
        )
        print(f"Fetching 2025 ERA5 + Solar archive batch {start // 4 + 1}/5...")
        payload = fetch_json(arch_url)
        if isinstance(payload, dict):
            payload = [payload]

        for idx_in_batch, site_payload in enumerate(payload):
            site_idx = start + idx_in_batch
            loc = batch[idx_in_batch]
            elev_m = round(float(elevations[site_idx]), 1)
            hourly = site_payload["hourly"]
            times = hourly["time"]
            temps = hourly["temperature_2m"]
            rhs = hourly["relative_humidity_2m"]
            solars = hourly.get("shortwave_radiation", [0.0] * len(times))

            m_days: dict[int, set[str]] = {m: set() for m in range(1, 13)}
            m_liters = {m: 0.0 for m in range(1, 13)}
            m_kwh = {m: 0.0 for m in range(1, 13)}
            m_rh_sum = {m: 0.0 for m in range(1, 13)}
            m_t_sum = {m: 0.0 for m in range(1, 13)}
            m_solar_wh = {m: 0.0 for m in range(1, 13)}
            m_cnt = {m: 0 for m in range(1, 13)}
            m_elig = {m: 0 for m in range(1, 13)}
            m_night_rh: dict[int, list[float]] = {m: [] for m in range(1, 13)}

            daytime_rh_vals = []
            nighttime_rh_vals = []
            daily_groups: dict[str, list[tuple[int, float, float]]] = {}

            for t_str, temp_c, rh_pct, sol_w in zip(times, temps, rhs, solars):
                if temp_c is None or rh_pct is None:
                    continue
                sw = float(sol_w) if sol_w is not None else 0.0
                month = int(t_str[5:7])
                day_key = t_str[:10]
                hour = int(t_str[11:13])

                m_days[month].add(day_key)
                m_rh_sum[month] += rh_pct
                m_t_sum[month] += temp_c
                m_solar_wh[month] += sw
                m_cnt[month] += 1

                if 10 <= hour <= 16:
                    daytime_rh_vals.append(rh_pct)
                if hour >= 22 or hour <= 6:
                    nighttime_rh_vals.append(rh_pct)
                    m_night_rh[month].append(rh_pct)

                daily_groups.setdefault(day_key, []).append((hour, float(temp_c), float(rh_pct)))

                elig, l_hr, kwh_hr, _ = hourly_gen_m1(float(temp_c), float(rh_pct), elev_m)
                if elig:
                    m_elig[month] += 1
                    m_liters[month] += l_hr
                    m_kwh[month] += kwh_hr

            # 365-Day Synthetic Forecast-Noise Sensitivity Test + Fixed Night Timer + Naive Daytime
            rng = random.Random(42 + site_idx * 1009)
            oracle_annual_l = 0.0
            nada_forecast_annual_l = 0.0
            fixed_night_timer_annual_l = 0.0
            naive_daytime_annual_l = 0.0

            # Daytime-first hour order: 08:00..23:00 then 00:00..07:00
            daytime_order_hours = list(range(8, 24)) + list(range(0, 8))
            # Dumb Fixed Night Timer clock priority (zero forecast): 00:00..06:00 first, then adjacent night hours
            fixed_night_order_hours = [
                0, 1, 2, 3, 4, 5, 6, 23, 22, 7, 21, 20, 8, 19, 18, 9, 17, 16, 10, 15, 14, 11, 13, 12
            ]

            for day_key in sorted(daily_groups.keys()):
                day_entries = daily_groups[day_key]
                if len(day_entries) < 20:
                    continue
                actual_perf = [hourly_gen_m1(t, r, elev_m) for (_, t, r) in day_entries]

                # Oracle ranking by actual L/kWh
                oracle_rank = sorted(
                    range(len(day_entries)),
                    key=lambda i: actual_perf[i][3],
                    reverse=True,
                )
                oracle_annual_l += run_daily_knapsack_realized(
                    oracle_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                # NADA Forecast-Noise Sensitivity ranking (synthetic sigma_T=1.5C, sigma_RH=7%)
                fc_scores = []
                for i, (_, t, r) in enumerate(day_entries):
                    t_fc = t + rng.gauss(0.0, 1.5)
                    r_fc = max(5.0, min(100.0, r + rng.gauss(0.0, 7.0)))
                    _, _, _, fc_eff = hourly_gen_m1(t_fc, r_fc, elev_m)
                    fc_scores.append((fc_eff, i))
                fc_rank = [idx for (_, idx) in sorted(fc_scores, reverse=True)]
                nada_forecast_annual_l += run_daily_knapsack_realized(
                    fc_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                hour_to_idx = {h: idx for idx, (h, _, _) in enumerate(day_entries)}

                # Dumb Fixed Night Timer (00:00–06:00 priority, no forecast, exact same 20 kWh budget)
                fixed_timer_rank = [
                    hour_to_idx[h] for h in fixed_night_order_hours if h in hour_to_idx
                ]
                fixed_night_timer_annual_l += run_daily_knapsack_realized(
                    fixed_timer_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                # Naive Equal-Energy Daytime Dispatch (08:00 onward using exact same 20 kWh budget)
                naive_rank = [hour_to_idx[h] for h in daytime_order_hours if h in hour_to_idx]
                naive_daytime_annual_l += run_daily_knapsack_realized(
                    naive_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

            oracle_capture_pct = (
                round((nada_forecast_annual_l / oracle_annual_l) * 100.0, 1)
                if oracle_annual_l > 0
                else 0.0
            )
            fixed_timer_oracle_capture_pct = (
                round((fixed_night_timer_annual_l / oracle_annual_l) * 100.0, 1)
                if oracle_annual_l > 0
                else 0.0
            )
            gain_vs_fixed_timer_pct = (
                round(
                    ((nada_forecast_annual_l - fixed_night_timer_annual_l) / fixed_night_timer_annual_l)
                    * 100.0,
                    1,
                )
                if fixed_night_timer_annual_l > 0
                else 0.0
            )
            gain_vs_naive_pct = (
                round(((nada_forecast_annual_l - naive_daytime_annual_l) / naive_daytime_annual_l) * 100.0, 1)
                if naive_daytime_annual_l > 0
                else 0.0
            )

            monthly = []
            annual_liters = 0.0
            annual_kwh = 0.0
            annual_elig = 0
            annual_rh_sum = 0.0
            annual_solar_wh = 0.0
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
                peak_sun_hrs = (m_solar_wh[m] / 1000.0) / n_days

                monthly.append(
                    {
                        "month": m,
                        "avgDailyLiters": round(avg_daily_l, 1),
                        "avgLitersPerKwh": round(avg_l_kwh, 2),
                        "meanRhPct": round(mean_rh, 1),
                        "meanTempC": round(mean_t, 1),
                        "peakNightRhPct": round(p90_night_rh, 1),
                        "eligibleHoursPerDay": round(elig_hrs_day, 1),
                        "meanPeakSunHours": round(peak_sun_hrs, 2),
                    }
                )
                annual_liters += m_liters[m]
                annual_kwh += m_kwh[m]
                annual_elig += m_elig[m]
                annual_rh_sum += m_rh_sum[m]
                annual_solar_wh += m_solar_wh[m]
                annual_cnt += m_cnt[m]

            if loc["id"] == "mezairaa":
                mezairaa_truth_daily = daily_groups
                mezairaa_elev_m = elev_m

            atlas_sites.append(
                {
                    **loc,
                    "elevationM": elev_m,
                    "annualAvgDailyLiters": round(annual_liters / 365.0, 1),
                    "annualTotalLitersGenM1": round(annual_liters),
                    "annualAvgLitersPerKwh": round(annual_liters / annual_kwh, 2) if annual_kwh > 0 else 0.0,
                    "annualMeanRhPct": round(annual_rh_sum / max(1, annual_cnt), 1),
                    "daytimeMeanRhPct": round(sum(daytime_rh_vals) / max(1, len(daytime_rh_vals)), 1),
                    "nighttimeMeanRhPct": round(sum(nighttime_rh_vals) / max(1, len(nighttime_rh_vals)), 1),
                    "meanPeakSunHours": round((annual_solar_wh / 1000.0) / 365.0, 2),
                    "annualEligibleHoursPerDay": round(annual_elig / 365.0, 1),
                    "backtest": {
                        "budgetKwhPerDay": EQUAL_ENERGY_BUDGET_KWH_DAY,
                        "oracleAnnualLiters": round(oracle_annual_l),
                        "nadaForecastAnnualLiters": round(nada_forecast_annual_l),
                        "fixedNightTimerAnnualLiters": round(fixed_night_timer_annual_l),
                        "naiveDaytimeAnnualLiters": round(naive_daytime_annual_l),
                        "oracleCapturePct": oracle_capture_pct,
                        "fixedTimerOracleCapturePct": fixed_timer_oracle_capture_pct,
                        "gainVsFixedTimerPct": gain_vs_fixed_timer_pct,
                        "gainVsNaiveEqualEnergyPct": gain_vs_naive_pct,
                    },
                    "monthly": monthly,
                }
            )
            print(
                f"  -> {loc['id']}: {round(annual_liters/365.0,1)} L/d | NADA={oracle_capture_pct}% Oracle vs FixedNightTimer={fixed_timer_oracle_capture_pct}% ({gain_vs_fixed_timer_pct:+.1f}% vs Timer, +{gain_vs_naive_pct}% vs NaiveDay)"
            )
        time.sleep(0.8)

    # 2b. Real Archived NWP Forecast Backtest for Mezaira'a (H2 2025: 2025-07-01 .. 2025-12-31)
    archived_forecast_backtest = None
    try:
        print("Fetching real Open-Meteo Historical Forecast Archive for Mezaira'a (2025-07-01 to 2025-12-31)...")
        hf_url = (
            "https://historical-forecast-api.open-meteo.com/v1/forecast?"
            "latitude=23.1435&longitude=53.7881&start_date=2025-07-01&end_date=2025-12-31"
            "&hourly=temperature_2m,relative_humidity_2m&timezone=Asia%2FDubai"
        )
        hf_payload = fetch_json(hf_url)
        hf_hourly = hf_payload["hourly"]
        hf_daily: dict[str, dict[int, tuple[float, float]]] = {}
        for t_str, ft, frh in zip(
            hf_hourly["time"],
            hf_hourly["temperature_2m"],
            hf_hourly["relative_humidity_2m"],
        ):
            if ft is None or frh is None:
                continue
            d_key = t_str[:10]
            hr = int(t_str[11:13])
            hf_daily.setdefault(d_key, {})[hr] = (float(ft), float(frh))

        daytime_order_hours = list(range(8, 24)) + list(range(0, 8))
        fixed_night_order_hours = [
            0, 1, 2, 3, 4, 5, 6, 23, 22, 7, 21, 20, 8, 19, 18, 9, 17, 16, 10, 15, 14, 11, 13, 12
        ]

        hf_days = 0
        hf_oracle_l = 0.0
        hf_real_fc_l = 0.0
        hf_fixed_timer_l = 0.0
        hf_naive_day_l = 0.0

        for d_key in sorted(mezairaa_truth_daily.keys()):
            if d_key not in hf_daily:
                continue
            truth_entries = mezairaa_truth_daily[d_key]
            fc_map = hf_daily[d_key]
            if len(truth_entries) < 20 or len(fc_map) < 20:
                continue
            hf_days += 1
            actual_perf = [hourly_gen_m1(t, r, mezairaa_elev_m) for (_, t, r) in truth_entries]
            hour_to_idx = {h: idx for idx, (h, _, _) in enumerate(truth_entries)}

            oracle_rank = sorted(
                range(len(truth_entries)),
                key=lambda i: actual_perf[i][3],
                reverse=True,
            )
            hf_oracle_l += run_daily_knapsack_realized(
                oracle_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            fc_scores = []
            for i, (h, _, _) in enumerate(truth_entries):
                if h in fc_map:
                    ft, frh = fc_map[h]
                    _, _, _, fc_eff = hourly_gen_m1(ft, frh, mezairaa_elev_m)
                else:
                    fc_eff = 0.0
                fc_scores.append((fc_eff, i))
            fc_rank = [idx for (_, idx) in sorted(fc_scores, reverse=True)]
            hf_real_fc_l += run_daily_knapsack_realized(
                fc_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            fixed_rank = [hour_to_idx[h] for h in fixed_night_order_hours if h in hour_to_idx]
            hf_fixed_timer_l += run_daily_knapsack_realized(
                fixed_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            naive_rank = [hour_to_idx[h] for h in daytime_order_hours if h in hour_to_idx]
            hf_naive_day_l += run_daily_knapsack_realized(
                naive_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

        if hf_days >= 30 and hf_oracle_l > 0:
            archived_forecast_backtest = {
                "siteId": "mezairaa",
                "siteName": "Mezaira'a (Liwa Oasis)",
                "period": "2025-07-01 to 2025-12-31",
                "daysEvaluated": hf_days,
                "budgetKwhPerDay": EQUAL_ENERGY_BUDGET_KWH_DAY,
                "oracleLiters": round(hf_oracle_l),
                "realForecastLiters": round(hf_real_fc_l),
                "fixedTimerLiters": round(hf_fixed_timer_l),
                "naiveDaytimeLiters": round(hf_naive_day_l),
                "realForecastCapturePct": round((hf_real_fc_l / hf_oracle_l) * 100.0, 1),
                "fixedTimerCapturePct": round((hf_fixed_timer_l / hf_oracle_l) * 100.0, 1),
                "gainVsFixedTimerPct": round(
                    ((hf_real_fc_l - hf_fixed_timer_l) / hf_fixed_timer_l) * 100.0, 1
                )
                if hf_fixed_timer_l > 0
                else 0.0,
                "gainVsNaiveDaytimePct": round(
                    ((hf_real_fc_l - hf_naive_day_l) / hf_naive_day_l) * 100.0, 1
                )
                if hf_naive_day_l > 0
                else 0.0,
            }
            print(
                f"  -> Real Archived Forecast Backtest ({hf_days}d): RealFC={archived_forecast_backtest['realForecastCapturePct']}% Oracle vs FixedTimer={archived_forecast_backtest['fixedTimerCapturePct']}% ({archived_forecast_backtest['gainVsFixedTimerPct']:+.1f}% vs Timer, +{archived_forecast_backtest['gainVsNaiveDaytimePct']}% vs Naive)"
            )
        else:
            print(f"Historical Forecast Archive insufficient days ({hf_days}); skipping.")
    except Exception as exc:
        print(f"Historical Forecast Archive unavailable ({exc}); retaining disclosure.")

    atlas_out = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S+04:00"),
        "year": 2025,
        "referenceModel": "GEN-M1 (220 L/day rated @ 30C 80% RH, smooth ramp >=15C >=20% RH)",
        "backtestAssumptions": "Synthetic Forecast-Noise Sensitivity Test on 2025 ERA5 truth (σT=1.5°C, σRH=7%, equal 20 kWh/day) — compares Perfect Oracle, NADA Forecast, Fixed Night Timer (00:00–06:00), and Naive Daytime Dispatch.",
        "archivedForecastBacktest": archived_forecast_backtest,
        "dataSource": "Open-Meteo ERA5 Reanalysis (8,760h/site, 2025) & Copernicus GLO-30 DEM (CC-BY 4.0)",
        "sites": atlas_sites,
    }
    (out_dir / "alDhafraAtlas.json").write_text(
        json.dumps(atlas_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 3. Live 48-hour forecast + CAMS air quality + shortwave_radiation for Mezaira'a
    print("Fetching 48-hour forecast + solar + CAMS PM10 snapshot for Mezaira'a...")
    wx_url = (
        "https://api.open-meteo.com/v1/forecast?"
        "latitude=23.1435&longitude=53.7881"
        "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,shortwave_radiation"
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
    sol_arr = wx.get("shortwave_radiation", [0.0] * len(wx["time"]))
    for i, t_str in enumerate(wx["time"][:48]):
        hours.append(
            {
                "time": t_str,
                "tempC": round(float(wx["temperature_2m"][i]), 1),
                "rhPct": round(float(wx["relative_humidity_2m"][i]), 1),
                "dewPointC": round(float(wx["dew_point_2m"][i]), 1),
                "solarWm2": round(float(sol_arr[i]), 1) if sol_arr[i] is not None else 0.0,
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
        "dataSource": "Open-Meteo Weather + Solar Forecast & CAMS Air Quality API (Cached Snapshot)",
        "hours": hours,
    }
    (out_dir / "cachedForecast.json").write_text(
        json.dumps(cached_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Successfully updated alDhafraAtlas.json ({len(atlas_sites)} sites) & cachedForecast.json ({len(hours)}h).")


if __name__ == "__main__":
    main()
