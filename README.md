# NADA (ندى) — Al Dhafra AWG Siting Atlas, Off-Grid Solar Sizer & Dust-Safe Automation

Built for **Tatweer Hackathon 2026 (Track 1: Environment — The Ma Hawa Environment Award)** in Mezaira'a, Liwa, Abu Dhabi.

> **Milestone 3 Simulation Disclosure:**  
> While this repository runs against **real Al Dhafra GPS coordinates**, **175,200 real hourly 2025 ERA5 records** (20 settlements × 8,760 hours), **Copernicus GLO-30 elevations**, and **live Open-Meteo / CAMS `PM₁₀` air-quality forecasts**, all AWG water yields (`L/h`, `L/kWh`), battery SoC curves, and AED-per-liter cost estimates are outputs of a **thermodynamic and economic simulation** — not live telemetry from an instrumented Ma Hawa machine. All model assumptions and uncalibrated uncertainties (`±15%`) are explicitly disclosed below and inside the application UI.

---

## Key Capabilities (v3.0)

1. **Al Dhafra Deployment Atlas & Indicative UAE LCOW (`AED/L`):**
   - Ranks **20 real Al Dhafra sites** across **8,760 hourly 2025 ERA5 records/site** (`Dalma Island` `151.5 L/day` vs. `Mezaira'a` `52.7 L/day` vs. `Shah` `45.7 L/day` on `GEN-M1` — a ~3× yield gradient).
   - Quantifies Al Dhafra's **Solar–Humidity Phase Mismatch** (e.g., Mezaira'a `25.7%` midday RH vs. `55.3%` nighttime RH) to size fleet counts, solar PV arrays (`kWp`), and LiFePO₄ battery capacity (`kWh`).
   - Computes indicative **Off-Grid Levelized Cost of Water (`AED 0.30–0.82/L` across the 20 sites for `GEN-M1`)** and benchmarks honestly against UAE market alternatives: economical vs. **bottled drinking water (`AED 1.00–2.00/L`)**, **NOT** competitive with **bulk agricultural RO (`AED 0.02–0.05/L`)** or **on-road desert tanker water (`AED 0.05–0.12/L`)**.

2. **Equal-CAPEX Off-Grid Solar Comparison (`PV-Only` vs. `PV + Battery`):**
   - Eliminates unequal-hardware comparisons by sizing an **Equal-CAPEX PV-Only** alternative (`0 kWh` battery — spending the entire battery AED budget on extra PV panels) vs. **NADA PV + Battery Night-Shift** at identical total system cost.
   - Example on the cached Mezaira'a 48h forecast (`AED 93,700` CAPEX): `Equal-CAPEX PV-Only` (`12.09 kWp`, `0` battery) yields **`41.8 L`** (`AED 1.72/L`), whereas `NADA PV + Battery` (`4.5 kWp + 18 kWh`) yields **`81.8 L`** (`+95.8%`, `AED 0.95/L`).
   - Includes live-editable `PV AED/kWp` and `Battery AED/kWh` inputs in the simulator.

3. **Equal-Energy Scheduler, Fixed Night Timer (`00:00–06:00`) Baseline & Real Archived Forecast Backtest:**
   - Tests forecast dispatch honestly against **three equal-energy baselines** (`same kWh/day`): **Perfect Oracle**, **Dumb Fixed Night Timer (`00:00–06:00`, zero forecast)**, and **Naive Daytime Dispatch (`08:00+`)**.
   - **Honest empirical finding:** In Al Dhafra's repetitive diurnal desert humidity cycle, a dumb `00:00–06:00` timer already captures **`97.8%–99.1%`** of Oracle water in the 2025 ERA5 sensitivity test (`NADA vs. Fixed Timer`: `-0.1%` to `+1.2%`; H2 2025 Real Open-Meteo Archived Forecast in Mezaira'a over `184 days`: `100.0%` Oracle vs. `98.0%` Timer, `+2.0%` vs. Timer, `+11.3%` vs. Daytime).
   - NADA therefore anchors its value on what a wall timer cannot do: **(a) regional siting (`3×` site spread), (b) equal-CAPEX off-grid solar+battery sizing (`AED/L`), and (c) proactive CAMS `PM₁₀` dust-storm lockouts**.

4. **Closed-Loop Automation (`GET /api/schedule`) & Offline Demo Mode:**
   - Machine-readable JSON smart-relay endpoint (`/api/schedule`) outputs `relayStateNow: "ON" | "OFF"` and transition timestamps for Wi-Fi contactors (Shelly/Tuya) or Modbus PLCs, alongside bilingual English/Arabic WhatsApp run plans, CSV, and PDF audit reports.
   - Includes a **`Live API` / `Offline Demo`** header toggle for instant stage rehearsal using the cached Mezaira'a snapshot.

---

## Simulation & Model Uncertainty Disclosure

- **Verified Open Inputs (CC-BY 4.0):** Open-Meteo Weather & Solar Forecast (`/v1/forecast`), Open-Meteo ERA5 Reanalysis Archive (`/v1/archive`, 2025), Open-Meteo Historical Forecast Archive (`historical-forecast-api.open-meteo.com`, H2 2025 Mezaira'a), Copernicus GLO-30 Elevation (`/v1/elevation`), and CAMS Air Quality (`PM₁₀`, `PM₂.₅`, `dust`). *(Commercial municipal rollout requires an Open-Meteo Commercial license or UAE National Center of Meteorology (NCM) live station feed.)*
- **Uncalibrated Thermodynamic Assumptions:** Ma Hawa published capacities/cutoffs (`GENNY` `30 L/d`, `GEN-M1` `220 L/d`, `GEN-M PRO` `900 L/d`, `GEN-L` `6,000 L/d`) are modeled using ASHRAE moist-air enthalpy/humidity ratio with assumed `0.20 kWh/L` at `30°C / 80% RH`, `T_coil = 2.5°C`, smooth low-load cutoff ramps, and an explicitly disclosed **`±15%` uncalibrated yield uncertainty band** until calibrated against Ma Hawa psychrometric chamber curves or a 7-day field flow-meter/kWh logger.
- **Indicative Economics Assumptions (`src/lib/economics.ts`):** Commercial PV `AED 3,200/kWp`, LiFePO₄ battery `AED 1,350/kWh`, `GEN-M1` `AED 55,000` (indicative planning estimate, not a Ma Hawa quote), 10-yr PV/AWG life, 7-yr battery life, `4%/yr` O&M, and ADDC grid tariff `AED 0.294/kWh`.
- **Archived Forecast Disclosure:** Open-Meteo's Historical Forecast Archive stitches short-range operational NWP runs, and the 365-day 20-site table uses a synthetic forecast-noise perturbation (`σT = 1.5°C`, `σRH = 7%`) on 2025 ERA5 truth and is labeled accordingly.

---

## Architecture

- `src/app/page.tsx` — Bilingual (English/Arabic RTL) workspace shell + `Live API` / `Offline Demo` toggle
- `src/components/AlDhafraAtlasView.tsx` — 20-site interactive Al Dhafra SVG atlas, fleet & solar+battery sizer, and LCOW ranking table
- `src/components/ForecastWorkspace.tsx` & `ForecastChart.tsx` — 48h forecast chart with solar overlay, Equal-CAPEX simulator (`AED/L`), 4-column equal-kWh audit table, Pareto curve, WhatsApp/CSV/PDF exports
- `src/components/MethodologyView.tsx` — Real H2 2025 archived forecast backtest, 365-day noise sensitivity test vs. fixed night timer, psychrometric equations, and water cost benchmarks
- `src/lib/` — `psychrometrics.ts`, `awgModels.ts`, `economics.ts`, `solarSizing.ts`, `scheduler.ts`, `automationExport.ts`, `exportSchedule.ts`
- `src/app/api/forecast/route.ts` & `src/app/api/schedule/route.ts` — Live weather/CAMS proxy (with cached fallback) and smart-relay automation endpoint
- `scripts/fetch_al_dhafra_atlas.py` & `scripts/verify_physics.ts` — 2025 ERA5 data builder & physics/economics verification suite

---

## Local Setup & Verification

```powershell
npm install
npm run dev
```
Open `http://localhost:3000`.

To run TypeScript checks, production build, and verify the physics/economics/backtest assertions:
```powershell
npx tsc --noEmit -p tsconfig.json
.\node_modules\.bin\tsc --outDir .tmp_verify --module commonjs --target es2022 --moduleResolution node --esModuleInterop --resolveJsonModule --skipLibCheck scripts\verify_physics.ts
node .tmp_verify\scripts\verify_physics.js
Remove-Item -Recurse -Force .tmp_verify
npm run build
```

---

## Deploying a Live Demo Link on Vercel

1. Push this repository to GitHub (`git push -u origin master` — keep incremental commits intact).
2. Import the repository at [vercel.com](https://vercel.com) (framework preset **Next.js**, default build/output settings) and click **Deploy**.
3. Use the **Offline Demo** header toggle during live pitches if venue Wi-Fi fluctuates.
