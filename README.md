# NADA (ندى)

**Al Dhafra AWG Siting Atlas, Equal-CAPEX Off-Grid Solar Sizer & Full-Year Water Economics.**

> *NADA tells Al Dhafra where to put Atmospheric Water Generators (AWGs), how much solar and battery they need, and what a liter will truly cost. We tested whether weather forecasting beats a simple `00:00–06:00` night timer — it barely does — so we built NADA around regional siting, equal-CAPEX solar+battery sizing, and full-year economics.*

---

## The Problem

1. **Extreme Microclimate Spread (`3.3×`):** Using 8,760 hours/site of 2025 ERA5 reanalysis, coastal islands (`Dalma 151.5 L/d`) produce over three times as much water per `GEN-M1` unit as deep desert dunes (`Shah 45.7 L/d`).
2. **Solar–Humidity Phase Mismatch:** Inland Al Dhafra solar irradiance peaks midday when desert air is driest (`25.7%` daytime RH vs. `55.3%` nighttime RH in Mezaira'a).
3. **Unrealistic Economic Comparisons:** Comparing unbuffered midday solar against bottled retail water ignores two fairer benchmarks: buying **more AWG units + larger PV (0 kWh battery)** on coastal islands, and **delivered 5-gallon (18.9 L) dispensers** (`AED 0.42–0.69/L`) vs. grid-connected power.

## What NADA Does

1. **Al Dhafra Deployment Atlas (`20 Sites × 8,760h ERA5`):**
   - Ranks coastal, island, oasis, and desert locations by full-year `2025` yield (`Dalma` → `Shah`), seasonal Winter/Summer off-grid LCOW (`AED 0.58–1.03/L` for 1× `GEN-M1 + 4.5 kWp PV + 18 kWh` battery), and ADDC grid LCOW (`AED 0.22–0.54/L`).
2. **Full-Year 8,760h Fair Counterfactual Simulator:**
   - Tests identical community fleet CAPEX (`AED 281,100`) across three strategies:
     - **`4× GEN-M1 + 19.09 kWp PV-Only (0 kWh battery)`**
     - **`3× GEN-M1 + 13.5 kWp PV + 54 kWh Battery + Dumb 00:00–06:00 Timer`**
     - **`3× GEN-M1 + 13.5 kWp PV + 54 kWh Battery + Forecast Dispatch`**
   - **Key empirical result:** On humid islands (**Dalma**), extra daytime PV+AWG units beat buying batteries (`86,604 vs 73,436 L/yr`, `-15.2%` battery delta). Inland (**Mezaira'a**), shifting power to night via batteries + a simple clock timer doubles yield (`45,035 vs 22,041 L/yr`, **`+104.3%`**). Forecast optimization adds only `+0%–4.3%` over a dumb night timer.
3. **Truth-Scored 24h-Ahead Backtest & Efficiency Sensitivity:**
   - Schedules hours using Open-Meteo `previous_day1` (`24h-ahead`, `184 days` H2 2025, `MAE_T = 1.1°C`, `MAE_RH = 5.9%`) and scores water **strictly against ERA5 truth** under a binding `10.0 kWh/day` cap (`97.1%` oracle capture vs `94.9%` fixed night timer, `+2.4%` vs timer, `+28.1%` vs daytime).
   - Stress-tests SEC anchors (`0.20 → 0.30 → 0.40 kWh/L`) and `±25%` CAPEX shifts, confirming **100% siting rank stability** (`Dalma #1 → Shah #20`).
4. **Dust-Storm Safety Guard & Offline Fail-Safe Control Loop (`/api/schedule`):**
   - Quantifies 2025 CAMS `PM₁₀` lockout trade-offs across all 20 sites (`1,892–3,890 h/yr ≥100 µg/m³` vs `150 µg/m³` storm cutoff) and exposes `/api/schedule` (`schemaVersion: "nada.relay.v2"`) with an automatic **`LOCAL_FIXED_NIGHT_TIMER (00:00–06:00 Asia/Dubai)`** offline fail-safe verified via `scripts/mock_relay_poll.ts`.

---

## Quick Start & Verification

```powershell
npm install
npm run dev
```
Open `http://localhost:3000`.

Verify TypeScript, physics/economics/sensitivity tests, offline fail-safe relay simulation, and production build:
```powershell
npx tsc --noEmit -p tsconfig.json
.\node_modules\.bin\tsc --outDir .tmp_verify --module commonjs --target es2022 --moduleResolution node --esModuleInterop --resolveJsonModule --skipLibCheck scripts\verify_physics.ts scripts\mock_relay_poll.ts
node .tmp_verify\scripts\verify_physics.js
node .tmp_verify\scripts\mock_relay_poll.js --offline-test
Remove-Item -Recurse -Force .tmp_verify
npm run build
```

---

## Data Sources & Simulation Disclosure

- **Simulation vs. Hardware Telemetry:** Coordinates, elevations (`Copernicus GLO-30`), 2025 weather (`ERA5`), `previous_day1` 24h forecasts, and `CAMS` `PM₁₀` are real public datasets (`Open-Meteo CC-BY 4.0`). Water outputs (`L/h`, `L/kWh`), SoC curves, and `AED/L` economics are simulations anchored to published `Ma Hawa` cutoffs and an assumed `0.20 kWh/L` (`30°C / 80% RH`, `T_coil = 2.5°C`) point with a `±15%` uncertainty band until calibrated with manufacturer chamber curves or field loggers (hence the `0.30–0.40 kWh/L` sensitivity table).
- **Market Fit Boundaries:** Under Abu Dhabi pricing benchmarks (`18.9L 5-gallon delivery` `AED 0.42–0.69/L`; `ADDC grid` `AED 0.294/kWh`), **off-grid solar AWGs (`AED 0.58–1.03/L`) are strictly suited for remote off-grid locations without municipal power or regular 5-gallon delivery** (replacing `AED 1–2/L` retail bottles), never for agricultural irrigation (`RO AED 0.02–0.05/L`).
- **Licensing:** Uses non-commercial Open-Meteo APIs (`CC-BY 4.0`) for prototyping; production deployment upgrades to Open-Meteo Commercial or UAE NCM station feeds.
