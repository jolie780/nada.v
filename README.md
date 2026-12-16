# NADA (ندى)

**Siting, off-grid solar sizing, and full-year water economics for Atmospheric Water Generators (AWGs) across Al Dhafra, UAE.**

**Live App:** https://nada-v.vercel.app  
**Track:** Tatweer Hackathon 2026 — Environment (Ma Hawa Award)  
**Basis:** Simulation across 20 real Al Dhafra coordinates using 2025 ERA5 climate and CAMS dust data (175,200 hourly records).

---

## Why NADA?

Atmospheric Water Generators can produce clean drinking water without pumping brackish aquifers or discharging RO brine, but performance across Al Dhafra varies by **3.3×** between coastal islands and deep inland desert. Sizing them poorly wastes solar panels and batteries where they are not needed—or installs units where cheaper water already exists.

| Site (2025 ERA5, 1× GEN-M1) | Avg Yield | Grid AWG Cost | Off-Grid Solar Cost | Equal-CAPEX Battery vs. 4× PV-Only |
|---|---:|---:|---:|---|
| **Dalma Island** (Coastal) | 151.5 L/d | AED 0.21/L | AED 0.58/L | **-15.2%** (4× PV-only wins) |
| **Mezaira'a, Liwa** (Inland Oasis) | 52.7 L/d | AED 0.49/L | AED 0.94/L | **+104.3%** (Night battery wins) |
| **Shah** (Deep Desert) | 45.7 L/d | AED 0.56/L | AED 1.03/L | **+93.0%** (Night battery wins) |

**Two practical takeaways:**
- **Grid vs. Off-Grid fit:** Grid-connected AWGs (AED 0.21–0.56/L) match or undercut Abu Dhabi 5-gallon dispenser delivery (AED 0.42–0.63/L) with zero RO brine. Off-grid solar AWGs (AED 0.58–1.03/L) make economic sense at remote islands, Liwa desert camps, farms, and wildlife outposts lacking grid power or trucked delivery—where they replace AED 1.00–2.00/L retail plastic bottles.
- **Siting beats forecasting:** In a truth-scored 24h archived-forecast backtest for Mezaira'a (H2 2025, 184 days), weather forecasting captured 97.1% of theoretical peak yield vs. 94.9% for a simple `00:00–06:00` night timer (+2.4%). NADA therefore prioritizes siting, equal-CAPEX solar/battery sizing, and transparent economics over forecast hype.

---

## What's Inside

1. **Deployment Atlas (Tab 1)** — Interactive 20-site Al Dhafra map, Dalma vs. Mezaira'a comparison, Simple vs. Engineering views, plain-English glossary & drinking-water safety guide, inline CAPEX + solar area (`m²`) breakdown, interactive `0.20 / 0.30 / 0.40 kWh/L` power-draw stress test, and annual plastic/RO-brine displacement metrics.
2. **48-Hour Scheduler & Relay Control (Tab 2)** — Live Open-Meteo weather + CAMS `PM₁₀` dust forecast (with offline demo fallback), equal-energy and off-grid battery simulator, WhatsApp/CSV/PDF exports, and an interactive **Offline Fail-Safe** relay tester.
3. **Validation & Economics (Tab 3)** — Truth-scored Mezaira'a H2 2025 backtest, full-year 8,760h multi-unit counterfactuals, non-uniform evaporator coil temperature sensitivity (`T_coil = 2.5°C → 9.0°C`), and a live cross-check against published Ma Hawa / Watergen (`26.7°C, 60% RH`) specs.

---

## Automated Relay Endpoint

Smart plugs or PLCs can poll `/api/schedule` for hourly on/off state and dust-storm lockouts:

```http
GET /api/schedule?lat=23.1435&lon=53.7881&model=gen-m1&budget=20&pm10=150
```

Returns `schemaVersion: "nada.relay.v2"` with `relayStateNow`, contiguous `runWindows`, and an offline fail-safe policy (`LOCAL_FIXED_NIGHT_TIMER`, `00:00–06:00 Asia/Dubai`, 180 min stale timeout).

---

## Run & Verify Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To run typechecking, physics/economics assertions, offline relay fail-safe tests, and a production build:

```bash
npx tsc --noEmit -p tsconfig.json
npm run build
```

Verification scripts live in `scripts/verify_physics.ts` and `scripts/mock_relay_poll.ts`.

---

## Project Structure

```text
src/
├── app/
│   ├── page.tsx                  # Main app shell (EN / AR RTL + Offline Demo toggle)
│   └── api/
│       ├── forecast/route.ts     # Live Open-Meteo + CAMS 48h feed with cached fallback
│       └── schedule/route.ts     # Machine-readable relay JSON (nada.relay.v2)
├── components/
│   ├── AlDhafraAtlasView.tsx     # Tab 1: Map, Fleet Sizer, CAPEX/m² math & Impact
│   ├── ForecastWorkspace.tsx     # Tab 2: 48h scheduler, solar/battery sim & fail-safe test
│   ├── ForecastChart.tsx         # Interactive 48h solar/RH/PM10 SVG chart
│   ├── MethodologyView.tsx       # Tab 3: Backtest, coil sensitivity & Ma Hawa cross-check
│   └── InfoTip.tsx               # Mobile-friendly plain-English glossary popovers
├── data/
│   ├── alDhafraAtlas.json        # 20 sites × 8,760h ERA5 + CAMS + H2 2025 forecast archive
│   └── cachedForecast.json       # Offline fallback snapshot (Mezaira'a)
└── lib/
    ├── psychrometrics.ts         # ASHRAE Magnus-Tetens condensation & smooth ramp model
    ├── solarSizing.ts            # Off-grid PV/LiFePO4 sizing, m² footprint & dispatch
    ├── economics.ts              # Straight-line LCOW, 5-gal benchmarks & coil sensitivity
    ├── scheduler.ts              # Equal-energy fractional knapsack + dust lockout
    ├── awgModels.ts              # Ma Hawa / Watergen unit specs & published std benchmarks
    ├── automationExport.ts       # Relay JSON builder + fail-safe policy
    └── exportSchedule.ts         # CSV and PDF audit report exporters
```

---

## Benchmarks, Limitations & User Testing

- **Published datasheet cross-check (`26.7°C, 60% RH`):** Compared against `mahawa.ae` / `watergen.com` standard specs, NADA's yield is conservative (`-15.3%` on GEN-L vs. `3,600 L/d`), and the `0.30 kWh/L` Field toggle matches published `0.35–0.40 kWh/L` energy draw within `-3.5%` to `+10.3%`. Full multi-point chamber curves are pending manufacturer calibration.
- **Abu Dhabi 5-gallon water benchmark (AED 0.42–0.63/L, checked 15 Dec 2026):** Al Ain Water (`alainwater.com`, AED 8–11), Oasis (`ouroasis.com`, AED 11), and Mai Dubai (AED 10–12) per 18.9 L jug.
- **Cost scope:** LCOW uses straight-line amortization (10 yr AWG/PV, 7 yr battery, 0% discount) + 4%/yr O&M. It excludes dedicated filter/UV/mineral cartridge swaps, lab water testing, PV dust washing, remote labor, and dust-lockout yield losses.
- **User testing (Milestone 3 → Finals):** Tested on the live Vercel deployment by a non-technical university student and an engineering reviewer. Their feedback directly shaped the plain-English glossary, desert water-safety guide, inline CAPEX & `m²` footprint breakdown, and `0.30 / 0.40 kWh/L` power-draw stress controls.
- **Licensing:** Uses Open-Meteo `CC-BY 4.0` non-commercial APIs for prototyping; production rollout transitions to Open-Meteo Commercial or UAE NCM feeds.

> **Disclaimer:** Independent student prototype built for Tatweer Hackathon 2026; not affiliated with or endorsed by Ma Hawa, Watergen, ADDC, or cited water suppliers. All trademarks and published specifications belong to their respective owners.
