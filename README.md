# NADA (ندى) — Atmospheric Water Yield Forecaster & Dust-Safe Scheduler for Al Dhafra

Built for **Tatweer Hackathon 2026 (Track 1: Environment — The Ma Hawa Environment Award)** in Mezaira'a, Liwa, Abu Dhabi.

## Problem Solved
Atmospheric Water Generators (AWGs) like **Ma Hawa** produce clean drinking water from ambient air without pumping scarce groundwater or dumping saline RO reject brine. However, across Al Dhafra's diverse microclimates (island, coastal, inland oasis, and deep desert):
- Specific energy consumption (`kWh/L`) varies more than 2× between humid coastal/night hours and hot, dry afternoons.
- High airborne particulate spikes (`PM₁₀`) degrade intake filters and risk contaminating condensate if units run blindly during dusty winds.

**NADA** solves this using **100% real meteorological & air quality data** and **standard ASHRAE moist-air thermodynamics**:
1. **48-Hour Psychrometric Forecaster & Knapsack Scheduler:** Fetches live Open-Meteo temperature/humidity/dewpoint forecasts and CAMS `PM₁₀`/`PM₂.₅` dust forecasts, filters out high-dust lockout hours and below-cutoff hours, and solves an exact energy-budget knapsack to select the highest `L/kWh` operating windows.
2. **Al Dhafra Suitability Atlas (20 Real Sites):** Analyzes 175,200 hours (`20 sites × 8,760 hours`) of real 2025 ERA5 reanalysis data to reveal month-by-month AWG yield across Dalma Island (`151.6 L/d` annual avg), Al Mirfa (`122.2 L/d`), Ruwais (`104.6 L/d`), Madinat Zayed (`75.5 L/d`), and Mezaira'a (`54.2 L/d`).
3. **Community & Operator Outputs:** Bilingual (`EN` / `العربية`) interface with 1-click **WhatsApp Run Plan sharing**, CSV telemetry export, and printable PDF run schedules.

## Tech Stack
- **Frontend & API:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, jsPDF
- **Data Sources (Open License, CC-BY 4.0):** Open-Meteo Weather Forecast API, Open-Meteo ERA5 Historical Archive (2025), Copernicus GLO-30 DEM Elevation, and CAMS Global Air Quality (`PM₁₀`, `PM₂.₅`, `dust`)

## Quick Start

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

### Refresh Historical Atlas & Offline Snapshot (Optional)
```powershell
python .\scripts\fetch_al_dhafra_atlas.py
```
