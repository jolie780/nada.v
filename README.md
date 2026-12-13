# NADA (ندى) — Al Dhafra AWG Siting Atlas, Off-Grid Solar Sizer & Dust-Safe Automation

Built for **Tatweer Hackathon 2026 (Track 1: Environment — The Ma Hawa Environment Award)** in Mezaira'a, Liwa, Abu Dhabi.

## Key Capabilities (v2.0)
1. **Al Dhafra Deployment Atlas & Off-Grid Fleet Sizer (20 Real Sites, 2025 ERA5):**
   - Evaluates **175,200 hourly ERA5 records** across 20 Al Dhafra settlements (`Dalma Island` `151.5 L/d` down to deep desert `45.7 L/d`) paired with **365-day 2025 Equal-Energy Backtesting** (`98.7%–99.4%` oracle capture).
   - Quantifies Al Dhafra's **Solar–Humidity Phase Mismatch** (e.g., Mezaira'a `25.7%` daytime RH vs. `55.3%` nighttime RH) to size AWG unit counts, solar PV arrays (`kWp`), and LiFePO₄ battery storage (`kWh`).
2. **Equal-Energy 48h Forecaster & Off-Grid Solar+Battery Simulator:**
   - Compares **NADA Optimal Schedule** against an **apples-to-apples Equal-Energy Daytime Baseline** (identical `kWh`), plus a Water-vs-Energy Pareto trade-off curve and explicit `±15%` yield uncertainty band.
   - Simulates identical solar PV panels running **Direct Midday Solar (0 kWh battery)** vs. **NADA Battery Night-Shift**.
3. **Closed-Loop Automation (`GET /api/schedule`) & Community Outputs:**
   - Machine-readable JSON relay endpoint (`relayStateNow: "ON" | "OFF"`) for Wi-Fi relays (Shelly/Tuya) or PLCs, plus 1-click bilingual WhatsApp Run Plans, CSV, and PDF exports.

## Data & Licensing Transparency
- **Prototype Open Sources (CC-BY 4.0):** Open-Meteo Weather & Solar Forecast, ERA5 Archive (2025), Copernicus GLO-30 Elevation, and CAMS `PM₁₀`/`PM₂.₅` Air Quality.
- **Production Deployment Path:** Open-Meteo Commercial API license or UAE National Center of Meteorology (NCM) feed, plus chamber curve calibration with Ma Hawa (`GENNY`, `GEN-M1`, `GEN-M PRO`, `GEN-L`).

## Quick Start
```powershell
npm install
npm run dev
```
Open `http://localhost:3000`.
