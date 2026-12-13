# NADA (ندى)

**Solar-psychrometric siting, off-grid sizing, and dust-safe automation for Atmospheric Water Generators (AWGs) in Al Dhafra.**

NADA helps municipal planners, off-grid facilities, and sustainability teams decide **where** in Al Dhafra to deploy air-to-water systems, **how much solar PV and battery storage** minimizes cost per liter, and **when** to automate operation around desert dust storms.

---

## The Problem

Deploying off-grid Atmospheric Water Generators across Abu Dhabi’s Al Dhafra region fails when units are sited or powered blindly:

- **Solar–Humidity Mismatch:** Desert solar irradiance peaks at midday when air is driest (e.g., `25.7%` mean daytime RH in Mezaira'a vs. `55.3%` at night). Running AWGs directly on daytime solar without storage misses the highest-yield nocturnal dew hours.
- **Cost & Siting Blind Spots:** Humidity varies roughly 3× between Gulf islands and deep desert dunes, and planners often lack transparent dirham-per-liter (`AED/L`) comparisons against extra PV panels or existing water supplies.
- **Avoidable Dust Wear:** Fixed night wall-timers keep pulling intake fans through shamal high-`PM₁₀` events, accelerating pre-filter clogging.

## The Solution

NADA combines a **full-year 2025 meteorological atlas** (175,200 hourly ERA5 records across 20 Al Dhafra settlements) with **live 48-hour weather/dust forecasts** (`Open-Meteo` + `CAMS`) and **ASHRAE moist-air thermodynamics** to turn raw climate data into concrete deployment and control decisions:

1. **Al Dhafra Deployment Atlas (`20 Sites`):** Ranks coastal, island, oasis, and deep-desert locations by modeled daily `GEN-M1` output (`Dalma Island` `151.5 L/day` down to `Shah` `45.7 L/day`), fleet unit counts, and indicative off-grid Levelized Cost of Water (`AED 0.30–0.82/L`).
2. **Equal-CAPEX Solar vs. Battery Simulator:** Evaluates off-grid `PV + LiFePO₄ Battery` against an **Equal-CAPEX PV-Only** array at the exact same AED budget with live-editable UAE panel and battery pricing. On Mezaira'a's snapshot (`AED 93,700` CAPEX), `4.5 kWp + 18 kWh` delivers `81.8 L` (`+95.8%`) over `12.09 kWp` PV-only (`41.8 L`).
3. **Dust-Safe Scheduler & Smart-Relay API (`/api/schedule`):** Generates 48-hour operating windows bounded by daily energy and `PM₁₀` lockouts, exposes a machine-readable JSON polling payload (`relayStateNow: "ON" | "OFF"`) for Shelly/Tuya relays or PLCs, and exports bilingual WhatsApp plans, CSVs, and PDFs.
4. **Bilingual Interface & Offline Rehearsal Mode:** Full English/Arabic (`RTL`) support plus a one-click `Offline Demo` switch backed by cached Mezaira'a forecasts.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS
- **Data Pipeline:** Python (`scripts/fetch_al_dhafra_atlas.py`) ingesting Open-Meteo ERA5 (2025), Copernicus GLO-30 DEM, and Open-Meteo / CAMS forecasts
- **Exports:** jsPDF (schedule audit reports), WhatsApp deep-links, CSV, REST JSON (`/api/forecast`, `/api/schedule`)

---

## Quick Start

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

To verify the thermodynamic and economic calculations and run a production build:

```powershell
npx tsc --noEmit -p tsconfig.json
.\node_modules\.bin\tsc --outDir .tmp_verify --module commonjs --target es2022 --moduleResolution node --esModuleInterop --resolveJsonModule --skipLibCheck scripts\verify_physics.ts
node .tmp_verify\scripts\verify_physics.js
Remove-Item -Recurse -Force .tmp_verify
npm run build
```

Deploy easily on **Vercel** with default Next.js build settings.

---

## Data Sources & Limitations

- **Simulation vs. Telemetry:** Location coordinates, elevation (GLO-30), 2025 hourly weather (ERA5), and live 48h `PM₁₀` air-quality forecasts are real public datasets, whereas water yields (`L/h`, `L/kWh`), battery state-of-charge curves, and `AED/L` economics are **modeled simulations** calibrated around published `Ma Hawa` cutoffs and an assumed `0.20 kWh/L` (`30°C / 80% RH`) / `2.5°C` coil reference with a disclosed **`±15%` uncertainty band** until verified against manufacturer chamber curves or field loggers.
- **Schedule vs. Fixed Night Timer:** Backtesting against 2025 ERA5 truth shows that a simple `00:00–06:00` night timer already captures `97.8%–99.1%` of optimal diurnal humidity hours (`+0%–2%` from forecast scheduling alone); NADA's primary gains come from site selection, equal-CAPEX solar/battery sizing, and dust-storm lockouts.
- **Economic Boundaries:** Under default UAE planning assumptions, off-grid solar AWG water (`AED 0.30–0.82/L`) is competitive with retail bottled drinking water (`AED 1.00–2.00/L`), not with bulk agricultural RO (`AED 0.02–0.05/L`) or on-road tanker water (`AED 0.05–0.12/L`).
- **Licensing:** Uses Open-Meteo non-commercial open APIs (`CC-BY 4.0`) for research/prototyping; commercial rollout upgrades to Open-Meteo Commercial or UAE NCM station feeds.
