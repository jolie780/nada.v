"""
NADA (ندى) — Real Al Dhafra Solar-Psychrometric Atlas, 8,760h Economics & Truth-Scored Backtest
Fetches 100% real data from Open-Meteo (CC-BY 4.0):
  1. Copernicus GLO-30 elevation for 20 real Al Dhafra settlements/landmarks.
  2. Full-year 2025 hourly ERA5 meteorological archive (8,760 hours/site):
     temperature_2m, relative_humidity_2m, dew_point_2m, and shortwave_radiation (W/m2).
  3. 2025 hourly CAMS Air Quality archive (pm10) to quantify annual dust lockout hours & water forfeited.
  4. Full-year 8,760h off-grid simulations comparing Equal-CAPEX Multi-Unit PV-Only vs.
     PV + Battery (Dumb 00:00–06:00 Timer) vs. PV + Battery (Forecast) with Winter/Summer LCOW.
  5. Binding 10 kWh/day 365-day noise sensitivity test + Truth-scored H2 2025 archived 24h-ahead forecast test.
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
EQUAL_ENERGY_BUDGET_KWH_DAY = 10.0  # Strictly binding across all 20 sites (~50-65% of desert daily capacity)

PV_PR = 0.78
BAT_DOD = 0.85
BAT_RTE = 0.90
PV_COST_AED_KWP = 3200.0
BAT_COST_AED_KWH = 1350.0
GEN_M1_CAPEX_AED = 55000.0
GRID_TARIFF_AED_KWH = 0.294

FIXED_NIGHT_ORDER = [
    0, 1, 2, 3, 4, 5, 6, 23, 22, 7, 21, 20, 8, 19, 18, 9, 17, 16, 10, 15, 14, 11, 13, 12
]
FIXED_NIGHT_RANK = {h: idx for idx, h in enumerate(FIXED_NIGHT_ORDER)}
DAYTIME_ORDER = list(range(8, 24)) + list(range(0, 8))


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


def simulate_8760_battery_dispatch(
    days_sorted: list[str],
    daily_entries_map: dict[str, list[tuple[int, float, float, float]]],
    elev_m: float,
    units: int,
    pv_kwp: float,
    bat_kwh: float,
    mode: str,  # "forecast_sim" | "fixed_timer"
    rng: random.Random,
) -> tuple[float, float, float]:
    """
    Continuous full-year 8,760-hour off-grid battery SoC simulation across 365 days.
    Returns (annual_liters, winter_liters_nov_mar, summer_liters_may_sep).
    """
    usable_bat = bat_kwh * BAT_DOD
    soc = usable_bat * 0.5
    total_l = 0.0
    winter_l = 0.0
    summer_l = 0.0

    for d_key in days_sorted:
        entries = daily_entries_map[d_key]
        if len(entries) < 20:
            continue
        month = int(d_key[5:7])
        solar_hours = [((sw / 1000.0) * pv_kwp * PV_PR) for (_, _, _, sw) in entries]
        day_solar_kwh = sum(solar_hours)
        day_budget = day_solar_kwh * 0.92
        actual_perf = [hourly_gen_m1(t, r, elev_m) for (_, t, r, _) in entries]

        if mode == "forecast_sim":
            scored = []
            for i, (h, t, r, _) in enumerate(entries):
                t_fc = t + rng.gauss(0.0, 1.5)
                r_fc = max(5.0, min(100.0, r + rng.gauss(0.0, 7.0)))
                _, _, _, eff_fc = hourly_gen_m1(t_fc, r_fc, elev_m)
                scored.append((eff_fc, i))
            rank_order = [idx for (_, idx) in sorted(scored, reverse=True)]
        else:
            rank_order = sorted(
                range(len(entries)),
                key=lambda i: FIXED_NIGHT_RANK.get(entries[i][0], 24),
            )

        planned_kwh = [0.0] * len(entries)
        rem = day_budget
        for idx in rank_order:
            if rem <= 0.01:
                break
            elig, _, kwh_u, _ = actual_perf[idx]
            if not elig or kwh_u <= 0.0:
                continue
            cap_kwh = kwh_u * units
            take = min(rem, cap_kwh)
            planned_kwh[idx] = take
            rem -= take

        day_l = 0.0
        for i, solar_kwh in enumerate(solar_hours):
            desired = planned_kwh[i]
            elig, l_u, kwh_u, _ = actual_perf[i]
            cap_kwh = kwh_u * units
            cap_l = l_u * units

            if solar_kwh >= desired:
                surplus = solar_kwh - desired
                soc = min(usable_bat, soc + surplus * BAT_RTE)
                if desired > 0 and elig and cap_kwh > 0:
                    day_l += cap_l * (desired / cap_kwh)
            else:
                deficit = desired - solar_kwh
                drawn = min(soc, deficit)
                soc -= drawn
                actual_load = min(cap_kwh, solar_kwh + drawn) if (elig and cap_kwh > 0) else 0.0
                if actual_load > 0:
                    day_l += cap_l * (actual_load / cap_kwh)

        total_l += day_l
        if month in (11, 12, 1, 2, 3):
            winter_l += day_l
        elif month in (5, 6, 7, 8, 9):
            summer_l += day_l

    return total_l, winter_l, summer_l


def compute_single_unit_annual_lcow(annual_liters: float, pv_kwp: float, bat_kwh: float) -> float:
    if annual_liters <= 0:
        return 0.0
    awg_capex = GEN_M1_CAPEX_AED
    pv_capex = pv_kwp * PV_COST_AED_KWP
    bat_capex = bat_kwh * BAT_COST_AED_KWH
    total_capex = awg_capex + pv_capex + bat_capex
    annual_cost = (awg_capex + pv_capex) / 10.0 + bat_capex / 7.0 + total_capex * 0.04
    return round(annual_cost / annual_liters, 3)


def fetch_json(url: str) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": "NADA-Tatweer-2026/4.0"})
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

    # 2. Fetch full-year 2025 ERA5 archive + CAMS 2025 PM10 in batches of 4
    atlas_sites = []
    mezairaa_truth_daily: dict[str, list[tuple[int, float, float, float]]] = {}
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

        # Fetch 2025 CAMS PM10 hourly archive in pairs with retry to avoid IncompleteRead
        pm10_by_batch_idx: list[dict[str, float]] = [{} for _ in batch]
        for sub_start in range(0, len(batch), 2):
            sub_batch = batch[sub_start : sub_start + 2]
            sub_lats = ",".join(str(loc["lat"]) for loc in sub_batch)
            sub_lons = ",".join(str(loc["lon"]) for loc in sub_batch)
            aq_arch_url = (
                f"https://air-quality-api.open-meteo.com/v1/air-quality?"
                f"latitude={sub_lats}&longitude={sub_lons}&start_date=2025-01-01&end_date=2025-12-31"
                f"&hourly=pm10&timezone=Asia%2FDubai"
            )
            for attempt in range(3):
                try:
                    aq_payload = fetch_json(aq_arch_url)
                    if isinstance(aq_payload, dict):
                        aq_payload = [aq_payload]
                    for si, aq_site in enumerate(aq_payload):
                        aq_h = aq_site.get("hourly", {})
                        for t_str, pm in zip(aq_h.get("time", []), aq_h.get("pm10", [])):
                            if pm is not None:
                                pm10_by_batch_idx[sub_start + si][t_str] = float(pm)
                    break
                except Exception as exc:
                    if attempt == 2:
                        print(f"  (Warning: 2025 CAMS PM10 sub-batch failed after 3 tries: {exc})")
                    time.sleep(0.6)

        for idx_in_batch, site_payload in enumerate(payload):
            site_idx = start + idx_in_batch
            loc = batch[idx_in_batch]
            elev_m = round(float(elevations[site_idx]), 1)
            hourly = site_payload["hourly"]
            times = hourly["time"]
            temps = hourly["temperature_2m"]
            rhs = hourly["relative_humidity_2m"]
            solars = hourly.get("shortwave_radiation", [0.0] * len(times))
            pm10_map = pm10_by_batch_idx[idx_in_batch]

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
            daily_groups: dict[str, list[tuple[int, float, float, float]]] = {}

            dust_days: set[str] = set()
            dust_hrs_100 = 0
            dust_hrs_150 = 0
            water_forfeited_100 = 0.0
            water_forfeited_150 = 0.0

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

                daily_groups.setdefault(day_key, []).append((hour, float(temp_c), float(rh_pct), sw))

                elig, l_hr, kwh_hr, _ = hourly_gen_m1(float(temp_c), float(rh_pct), elev_m)
                if elig:
                    m_elig[month] += 1
                    m_liters[month] += l_hr
                    m_kwh[month] += kwh_hr

                if t_str in pm10_map:
                    dust_days.add(day_key)
                    pm = pm10_map[t_str]
                    if pm >= 100.0:
                        dust_hrs_100 += 1
                        if elig:
                            water_forfeited_100 += l_hr
                    if pm >= 150.0:
                        dust_hrs_150 += 1
                        if elig:
                            water_forfeited_150 += l_hr

            # 365-Day Binding Equal-Energy Backtest (10 kWh/day!)
            rng = random.Random(42 + site_idx * 1009)
            oracle_annual_l = 0.0
            nada_forecast_annual_l = 0.0
            fixed_night_timer_annual_l = 0.0
            naive_daytime_annual_l = 0.0
            days_sorted = sorted(daily_groups.keys())

            for day_key in days_sorted:
                day_entries = daily_groups[day_key]
                if len(day_entries) < 20:
                    continue
                actual_perf = [hourly_gen_m1(t, r, elev_m) for (_, t, r, _) in day_entries]

                oracle_rank = sorted(
                    range(len(day_entries)),
                    key=lambda i: actual_perf[i][3],
                    reverse=True,
                )
                oracle_annual_l += run_daily_knapsack_realized(
                    oracle_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                fc_scores = []
                for i, (_, t, r, _) in enumerate(day_entries):
                    t_fc = t + rng.gauss(0.0, 1.5)
                    r_fc = max(5.0, min(100.0, r + rng.gauss(0.0, 7.0)))
                    _, _, _, fc_eff = hourly_gen_m1(t_fc, r_fc, elev_m)
                    fc_scores.append((fc_eff, i))
                fc_rank = [idx for (_, idx) in sorted(fc_scores, reverse=True)]
                nada_forecast_annual_l += run_daily_knapsack_realized(
                    fc_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                hour_to_idx = {h: idx for idx, (h, _, _, _) in enumerate(day_entries)}
                fixed_timer_rank = [
                    hour_to_idx[h] for h in FIXED_NIGHT_ORDER if h in hour_to_idx
                ]
                fixed_night_timer_annual_l += run_daily_knapsack_realized(
                    fixed_timer_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
                )

                naive_rank = [hour_to_idx[h] for h in DAYTIME_ORDER if h in hour_to_idx]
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

            # Full-Year 8,760h Equal-CAPEX Multi-Unit Counterfactuals (AED 281,100 community fleet CAPEX)
            # Battery Fleet: 3x GEN-M1 + 13.5 kWp PV + 54 kWh LiFePO4 = AED 281,100
            # Multi-Unit PV-Only Counterfactual: 4x GEN-M1 + 19.09 kWp PV + 0 kWh battery = AED 281,100
            bat_fleet_units = 3
            bat_fleet_pv = 13.5
            bat_fleet_kwh = 54.0
            fleet_capex = (
                bat_fleet_units * GEN_M1_CAPEX_AED
                + bat_fleet_pv * PV_COST_AED_KWP
                + bat_fleet_kwh * BAT_COST_AED_KWH
            )
            pv_only_units = 4
            pv_only_kwp = round((fleet_capex - pv_only_units * GEN_M1_CAPEX_AED) / PV_COST_AED_KWP, 2)

            fleet_fc_l, _, _ = simulate_8760_battery_dispatch(
                days_sorted, daily_groups, elev_m,
                bat_fleet_units, bat_fleet_pv, bat_fleet_kwh,
                "forecast_sim", random.Random(101 + site_idx),
            )
            fleet_timer_l, _, _ = simulate_8760_battery_dispatch(
                days_sorted, daily_groups, elev_m,
                bat_fleet_units, bat_fleet_pv, bat_fleet_kwh,
                "fixed_timer", random.Random(202 + site_idx),
            )

            pv_only_l = 0.0
            for d_key in days_sorted:
                for _, t, r, sw in daily_groups[d_key]:
                    solar_kwh = (sw / 1000.0) * pv_only_kwp * PV_PR
                    if solar_kwh <= 0.01:
                        continue
                    elig, l_u, kwh_u, _ = hourly_gen_m1(t, r, elev_m)
                    if not elig or kwh_u <= 0:
                        continue
                    max_fleet_kwh = kwh_u * pv_only_units
                    used = min(solar_kwh, max_fleet_kwh)
                    pv_only_l += (l_u * pv_only_units) * (used / max_fleet_kwh)

            bat_vs_multi_pv_pct = (
                round(((fleet_timer_l - pv_only_l) / pv_only_l) * 100.0, 1) if pv_only_l > 0 else 0.0
            )
            fc_vs_timer_bat_pct = (
                round(((fleet_fc_l - fleet_timer_l) / fleet_timer_l) * 100.0, 1)
                if fleet_timer_l > 0
                else 0.0
            )

            # Single-unit (1x GEN-M1) 8,760h seasonal & annual LCOW
            unit_1_l, unit_1_winter_l, unit_1_summer_l = simulate_8760_battery_dispatch(
                days_sorted, daily_groups, elev_m, 1, 4.5, 18.0, "fixed_timer", random.Random(303)
            )
            winter_days = sum(1 for d in days_sorted if int(d[5:7]) in (11, 12, 1, 2, 3))
            summer_days = sum(1 for d in days_sorted if int(d[5:7]) in (5, 6, 7, 8, 9))
            annual_offgrid_lcow = compute_single_unit_annual_lcow(unit_1_l, 4.5, 18.0)
            winter_lcow = compute_single_unit_annual_lcow(
                (unit_1_winter_l / max(1, winter_days)) * 365.0, 4.5, 18.0
            )
            summer_lcow = compute_single_unit_annual_lcow(
                (unit_1_summer_l / max(1, summer_days)) * 365.0, 4.5, 18.0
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

            # Grid-connected LCOW for 1x GEN-M1 operating full year on ADDC tariff
            grid_annual_cost = GEN_M1_CAPEX_AED / 10.0 + GEN_M1_CAPEX_AED * 0.04 + annual_kwh * GRID_TARIFF_AED_KWH
            annual_grid_lcow = round(grid_annual_cost / max(1.0, annual_liters), 3)

            dust_stats = (
                {
                    "daysCovered": len(dust_days),
                    "hoursAbove100": dust_hrs_100,
                    "hoursAbove150": dust_hrs_150,
                    "waterForfeitedLitersAt100": round(water_forfeited_100),
                    "waterForfeitedPctAt100": round(
                        (water_forfeited_100 / max(1.0, annual_liters)) * 100.0, 1
                    ),
                    "waterForfeitedLitersAt150": round(water_forfeited_150),
                    "waterForfeitedPctAt150": round(
                        (water_forfeited_150 / max(1.0, annual_liters)) * 100.0, 1
                    ),
                }
                if len(dust_days) > 30
                else None
            )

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
                    "offGridAnnual8760": {
                        "fleetCapexAed": round(fleet_capex),
                        "batteryFleetUnits": bat_fleet_units,
                        "batteryFleetPvKwp": bat_fleet_pv,
                        "batteryFleetStorageKwh": bat_fleet_kwh,
                        "pvOnlyUnits": pv_only_units,
                        "pvOnlyKwp": pv_only_kwp,
                        "nadaBatteryForecastLiters": round(fleet_fc_l),
                        "batteryFixedTimerLiters": round(fleet_timer_l),
                        "equalCapexMultiUnitPvOnlyLiters": round(pv_only_l),
                        "batteryVsMultiUnitPvPct": bat_vs_multi_pv_pct,
                        "forecastVsTimerOnBatteryPct": fc_vs_timer_bat_pct,
                        "annualOffGridLcowAedPerL": annual_offgrid_lcow,
                        "winterLcowAedPerL": winter_lcow,
                        "summerLcowAedPerL": summer_lcow,
                        "annualGridLcowAedPerL": annual_grid_lcow,
                        "winterAvgDailyLiters": round(unit_1_winter_l / max(1, winter_days), 1),
                        "summerAvgDailyLiters": round(unit_1_summer_l / max(1, summer_days), 1),
                    },
                    "dustStats": dust_stats,
                    "monthly": monthly,
                }
            )
            print(
                f"  -> {loc['id']}: {round(annual_liters/365.0,1)} L/d | 10kWh NADA={oracle_capture_pct}% vs Timer={fixed_timer_oracle_capture_pct}% | 8760h EqCAPEX: Bat+Timer={round(fleet_timer_l)}L vs {pv_only_units}xPV-Only={round(pv_only_l)}L ({bat_vs_multi_pv_pct:+.1f}%) | LCOW={annual_offgrid_lcow} (W:{winter_lcow}/S:{summer_lcow}) | Dust100={dust_hrs_100}h"
            )
        time.sleep(0.8)

    # 2b. Truth-Scored Real Archived 24h-Ahead Forecast Backtest (previous_runs API -> ERA5 Truth @ 10 kWh/day)
    archived_forecast_backtest = None
    hf_daily: dict[str, dict[int, tuple[float, float]]] = {}
    lead_label = "Day-Ahead (24h Out) Previous-Runs Archive"
    try:
        print("Fetching 24h-Ahead Archived Forecast (previous-runs-api) for Mezaira'a (2025-07-01 to 2025-12-31)...")
        prev_url = (
            "https://previous-runs-api.open-meteo.com/v1/forecast?"
            "latitude=23.1435&longitude=53.7881&start_date=2025-07-01&end_date=2025-12-31"
            "&hourly=temperature_2m_previous_day1,relative_humidity_2m_previous_day1&timezone=Asia%2FDubai"
        )
        pr_payload = fetch_json(prev_url)
        pr_hourly = pr_payload["hourly"]
        for t_str, ft, frh in zip(
            pr_hourly["time"],
            pr_hourly["temperature_2m_previous_day1"],
            pr_hourly["relative_humidity_2m_previous_day1"],
        ):
            if ft is None or frh is None:
                continue
            hf_daily.setdefault(t_str[:10], {})[int(t_str[11:13])] = (float(ft), float(frh))
    except Exception as exc:
        print(f"Previous-Runs API unavailable ({exc}), falling back to Historical Forecast Archive...")
        lead_label = "Operational Short-Range Historical Forecast Archive"
        try:
            hf_url = (
                "https://historical-forecast-api.open-meteo.com/v1/forecast?"
                "latitude=23.1435&longitude=53.7881&start_date=2025-07-01&end_date=2025-12-31"
                "&hourly=temperature_2m,relative_humidity_2m&timezone=Asia%2FDubai"
            )
            hf_payload = fetch_json(hf_url)["hourly"]
            for t_str, ft, frh in zip(
                hf_payload["time"],
                hf_payload["temperature_2m"],
                hf_payload["relative_humidity_2m"],
            ):
                if ft is None or frh is None:
                    continue
                hf_daily.setdefault(t_str[:10], {})[int(t_str[11:13])] = (float(ft), float(frh))
        except Exception as exc2:
            print(f"Historical Forecast Archive also unavailable ({exc2}).")

    if hf_daily:
        hf_days = 0
        hf_oracle_l = 0.0
        hf_real_fc_l = 0.0
        hf_fixed_timer_l = 0.0
        hf_naive_day_l = 0.0
        err_t_sum = 0.0
        err_rh_sum = 0.0
        err_cnt = 0

        for d_key in sorted(mezairaa_truth_daily.keys()):
            if d_key not in hf_daily:
                continue
            truth_entries = mezairaa_truth_daily[d_key]
            fc_map = hf_daily[d_key]
            if len(truth_entries) < 20 or len(fc_map) < 20:
                continue
            hf_days += 1
            # Ground Truth efficiency evaluated strictly on 2025 ERA5 truth
            actual_perf = [hourly_gen_m1(t, r, mezairaa_elev_m) for (_, t, r, _) in truth_entries]
            hour_to_idx = {h: idx for idx, (h, _, _, _) in enumerate(truth_entries)}

            oracle_rank = sorted(
                range(len(truth_entries)),
                key=lambda i: actual_perf[i][3],
                reverse=True,
            )
            hf_oracle_l += run_daily_knapsack_realized(
                oracle_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            # Select hours by Archived Forecast T/RH, then score water strictly against ERA5 truth
            fc_scores = []
            for i, (h, truth_t, truth_rh, _) in enumerate(truth_entries):
                if h in fc_map:
                    ft, frh = fc_map[h]
                    err_t_sum += abs(ft - truth_t)
                    err_rh_sum += abs(frh - truth_rh)
                    err_cnt += 1
                    _, _, _, fc_eff = hourly_gen_m1(ft, frh, mezairaa_elev_m)
                else:
                    fc_eff = 0.0
                fc_scores.append((fc_eff, i))
            fc_rank = [idx for (_, idx) in sorted(fc_scores, reverse=True)]
            hf_real_fc_l += run_daily_knapsack_realized(
                fc_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            fixed_rank = [hour_to_idx[h] for h in FIXED_NIGHT_ORDER if h in hour_to_idx]
            hf_fixed_timer_l += run_daily_knapsack_realized(
                fixed_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

            naive_rank = [hour_to_idx[h] for h in DAYTIME_ORDER if h in hour_to_idx]
            hf_naive_day_l += run_daily_knapsack_realized(
                naive_rank, actual_perf, EQUAL_ENERGY_BUDGET_KWH_DAY
            )

        if hf_days >= 30 and hf_oracle_l > 0:
            archived_forecast_backtest = {
                "siteId": "mezairaa",
                "siteName": "Mezaira'a (Liwa Oasis)",
                "leadTimeLabel": lead_label,
                "period": "2025-07-01 to 2025-12-31",
                "daysEvaluated": hf_days,
                "budgetKwhPerDay": EQUAL_ENERGY_BUDGET_KWH_DAY,
                "maeTempC": round(err_t_sum / max(1, err_cnt), 2),
                "maeRhPct": round(err_rh_sum / max(1, err_cnt), 1),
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
                f"  -> Truth-Scored {lead_label} ({hf_days}d @ {EQUAL_ENERGY_BUDGET_KWH_DAY}kWh/d): MAE_T={archived_forecast_backtest['maeTempC']}C, MAE_RH={archived_forecast_backtest['maeRhPct']}% | RealFC={archived_forecast_backtest['realForecastCapturePct']}% vs Timer={archived_forecast_backtest['fixedTimerCapturePct']}% ({archived_forecast_backtest['gainVsFixedTimerPct']:+.1f}% vs Timer, +{archived_forecast_backtest['gainVsNaiveDaytimePct']}% vs Naive)"
            )

    atlas_out = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S+04:00"),
        "year": 2025,
        "referenceModel": "GEN-M1 (220 L/day rated @ 30C 80% RH, smooth ramp >=15C >=20% RH)",
        "backtestAssumptions": "Binding 10 kWh/day Synthetic Forecast-Noise Test on 2025 ERA5 truth (σT=1.5°C, σRH=7%) — compares Oracle, NADA Forecast, Dumb Fixed Night Timer (00:00–06:00), and Naive Daytime.",
        "archivedForecastBacktest": archived_forecast_backtest,
        "dataSource": "Open-Meteo ERA5 Reanalysis, CAMS Air Quality (8,760h/site, 2025) & Copernicus GLO-30 DEM (CC-BY 4.0)",
        "sites": atlas_sites,
    }
    (out_dir / "alDhafraAtlas.json").write_text(
        json.dumps(atlas_out, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # 3. Live 48-hour forecast + CAMS air quality + shortwave_radiation for Mezaira'a (aligned to UAE hour)
    print("Fetching 48-hour forecast + solar + CAMS PM10 snapshot for Mezaira'a...")
    wx_url = (
        "https://api.open-meteo.com/v1/forecast?"
        "latitude=23.1435&longitude=53.7881"
        "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,shortwave_radiation"
        "&forecast_days=3&timezone=Asia%2FDubai"
    )
    aq_url = (
        "https://air-quality-api.open-meteo.com/v1/air-quality?"
        "latitude=23.1435&longitude=53.7881"
        "&hourly=pm10,pm2_5,dust"
        "&forecast_days=3&timezone=Asia%2FDubai"
    )
    wx = fetch_json(wx_url)["hourly"]
    aq = fetch_json(aq_url)["hourly"]

    hours = []
    sol_arr = wx.get("shortwave_radiation", [0.0] * len(wx["time"]))
    now_dubai_iso = time.strftime("%Y-%m-%dT%H:00")
    times_list = wx["time"]
    start_idx = next((i for i, t in enumerate(times_list) if t >= now_dubai_iso), 0)
    start_idx = min(start_idx, max(0, len(times_list) - 48))

    for i in range(start_idx, min(len(times_list), start_idx + 48)):
        hours.append(
            {
                "time": times_list[i],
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
