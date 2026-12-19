# NADA (ندى)

**Siting, off-grid solar sizing, full-year water economics, and dust-safe relay control for Atmospheric Water Generators (AWGs) across Al Dhafra, UAE.**

**Live App:** https://nada-v.vercel.app  
**Demo Video (3m 39s, 1080p):** https://nada-v.vercel.app/NADA_Demo_2026.mp4 *(also available in Tab 4 inside the app; voice generated with ElevenLabs)*  
**Track:** Tatweer Hackathon 2026 — Environment (Ma Hawa Award)  
**Basis:** Simulation across 20 real Al Dhafra coordinates using 2025 ERA5 climate and CAMS dust data (175,200 hourly records).

---

## Why NADA?

Atmospheric Water Generators produce clean drinking water without pumping brackish aquifers or discharging RO brine, but performance across Al Dhafra varies by **3.3×** between coastal islands and deep inland desert. Sizing them poorly wastes solar panels and batteries where they are not needed—or installs units where cheaper delivered water already reaches.

| Site (2025 ERA5, 1× GEN-M1) | Avg Yield | Grid AWG Cost | Off-Grid Solar Cost | Equal-CAPEX Battery vs. 4× PV-Only |
|---|---:|---:|---:|---|
| **Dalma Island** (Coastal) | 151.5 L/d | AED 0.20/L | AED 0.58/L | **-15.2%** (4× PV-only leads by **+17.9%**) |
| **Mezaira'a, Liwa** (Inland Oasis) | 52.7 L/d | AED 0.49/L | AED 0.94/L | **+104.3%** (Night battery wins) |
| **Shah** (Deep Desert) | 45.7 L/d | AED 0.56/L | AED 1.03/L | **+93.0%** (Night battery wins) |

**Two practical takeaways:**
- **Grid vs. Off-Grid fit:** Grid-connected AWGs (AED 0.20–0.56/L) match or undercut Abu Dhabi 5-gallon dispenser delivery (AED 0.42–0.63/L) with zero RO brine. Off-grid solar AWGs (AED 0.58–1.03/L) fit remote islands, Liwa desert camps, off-grid farms/outposts, and wildlife stations lacking grid power or 5-gal trucks—replacing AED 1.00–2.00/L retail plastic bottles.
- **Siting beats forecasting:** In a truth-scored 24h archived-forecast backtest for Mezaira'a (H2 2025, 184 days), weather forecasting captured 97.1% of theoretical peak yield vs. 94.9% for a simple `00:00–06:00` night timer (+2.4%). NADA therefore leads with siting, equal-CAPEX solar/battery sizing, and transparent economics over forecast hype.

---

## What's Inside

1. **Deployment Atlas (Tab 1)** — Interactive 20-site Al Dhafra map, Dalma vs. Mezaira'a comparison, Simple vs. Engineering views, plain-English glossary & drinking-water safety guide, inline CAPEX + solar area (`m²`) breakdown, interactive `0.20 / 0.30 / 0.40 kWh/L` power-draw stress test, and annual plastic/RO-brine displacement metrics.
2. **48-Hour Scheduler & Relay Control (Tab 2)** — Live Open-Meteo weather + CAMS `PM₁₀` dust forecast (with offline demo fallback), equal-energy and off-grid battery simulator, WhatsApp/CSV/PDF exports, and an interactive **Live API Poll + Offline Fail-Safe** tester.
3. **Validation, Novelty & Feasibility (Tab 3)** — Truth-scored Mezaira'a H2 2025 backtest, full-year 8,760h multi-unit counterfactuals, non-uniform evaporator coil temperature sensitivity (`T_coil = 2.5°C → 9.0°C`), Ma Hawa (`26.7°C, 60% RH`) spec cross-check, user-testing change log, and deployment economics.

---

## How NADA Differs from Existing Tools (Novelty)

| Capability | NADA (v5.4) | PVWatts / PVGIS | HOMER Pro / REopt | Vendor Brochures | Open-Meteo API |
|---|---|---|---|---|---|
| ASHRAE moist-air coil physics (`T_coil=2.5°C`, `±15%`) | **Yes** | No | No (generic load) | Single 26.7°C/60% pt | No (raw T/RH) |
| 20-site Al Dhafra 8,760h atlas (`3.3×` spread) | **Yes** | No | Single-site import | No | No |
| Equal-CAPEX fleet reversal (`+104.3%` vs `-15.2%`) | **Yes** | No | No AWG fleet flip | No | No |
| Verified UAE 5-gal benchmark + 5-item exclusions | **Yes** | No | No | No | No |
| Dust-guarded `nada.relay.v2` offline-safe API | **Yes** | No | No | No | No |

---

## Evidence from Real Users (`docs/USER_TESTING.md`)

Tested live on `https://nada-v.vercel.app` across **2 rounds (3 external testers)**:
- **Round 1 (15 Dec 2026):** Tested by a **2nd-year pharmacy student** (non-technical) and an **external engineering reviewer**.
- **Round 2 (18 Dec 2026):** Re-verified with a **legal counsel** (non-technical), who confirmed he understood most of the redesigned site right away while flagging that the engineering toolbar numbers remained heavy without a math/physics background.

Every friction point drove concrete `v5.0–v5.4` code changes (full log in [`docs/USER_TESTING.md`](docs/USER_TESTING.md)):

| User Friction Found | Shipped Change in Code |
|---|---|
| Unexplained `AWG`, `LCOW`, `ERA5` acronyms & mobile crowding | `InfoTip` popovers, Plain-English Beginner Guide, and dedicated `< md` mobile cards |
| *"Is water made of dusty desert air safe to drink?"* | Water-Safety panel on Tab 1 (`<2.5 µm` intake filter, carbon + `0.2 µm`, `UV-C`, WHO mineral balance) |
| Missing cost breakdown & opaque `4.5 kWp` / `18 kWh` math | Inline 3-part stacked CAPEX bar, `5.5 m²/kWp` solar footprint & explicit sizing equations |
| Filter swaps, lab tests & `40–50°C` losses hidden in Tab 3 | Front-page 5-item exclusions notice + live `0.20 / 0.30 / 0.40 kWh/L` power-draw stress test |
| Round-2 Legal Counsel: toolbar numbers confusing without math/physics | Unified **Simple View \| Engineering & Math** mode defaulting to 1 plain demand slider + 3 clean cards, plus simplified Hero/Tab-2 labels |

---

## Automated Relay Endpoint

Smart plugs or PLCs can poll `/api/schedule` for hourly on/off state and dust-storm lockouts:

```http
GET /api/schedule?lat=23.1435&lon=53.7881&model=gen-m1&budget=20&pm10=150
```

Returns `schemaVersion: "nada.relay.v2"` with `relayStateNow`, contiguous `runWindows`, and an offline fail-safe policy (`LOCAL_FIXED_NIGHT_TIMER`, `00:00–06:00 Asia/Dubai`, 180 min stale timeout).

---

## Real-World Feasibility (Who Runs It, What It Costs & Who Benefits)

- **Who runs it:** Pre-deployment, Ma Hawa / AWG engineers, Al Dhafra planners, and solar EPCs site and size systems on the web app. In daily operation, an off-the-shelf smart relay (`Shelly Pro / Tuya / PLC`) polls `/api/schedule` automatically—zero manual switching by farm staff.
- **What it costs:** Web + commercial weather API hosting runs **~AED 0–200/mo fleet-wide** (`Open-Meteo Commercial` or UAE NCM), plus **~AED 120–250 per site** for a DIN smart relay (`<0.5%` of an `AED 55,000` `GEN-M1`). All-in water costs `AED 0.20–0.56/L` (grid) and `AED 0.58–1.03/L` (off-grid solar).
- **Who benefits & scale impact:** Coastal towns replace RO brine at `AED 0.20–0.49/L`; deploying just **10 off-grid 150 L/d desert camps** (`1,500 L/d`) displaces **`1,095,000` single-use 500 mL bottles (~`13.1 t` PET/yr)** while avoiding `3.3×` mis-siting losses. Outreach log (`wg@baynunah.ae`, sent `17 Dec 2026`, awaiting reply): [`docs/OUTREACH_LOG.md`](docs/OUTREACH_LOG.md).

---

## Run & Verify Locally

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`. To run TypeScript typechecking, physics/relay tests, and a production build:

```bash
npm run typecheck
npm test
npm run build
```

Verification scripts live in `scripts/verify_physics.ts` and `scripts/mock_relay_poll.ts`.

---

## Project Structure

```text
docs/
├── USER_TESTING.md               # External user test notes & before/after engineering log
└── OUTREACH_LOG.md               # Honest dated Ma Hawa outreach record (no unverified claims)
src/
├── app/
│   ├── page.tsx                  # Main app shell (EN / AR RTL + Offline Demo + Tab 1-2 sync)
│   └── api/
│       ├── forecast/route.ts     # Live Open-Meteo + CAMS 48h feed with cached fallback
│       └── schedule/route.ts     # Machine-readable relay JSON (nada.relay.v2)
├── components/
│   ├── AlDhafraAtlasView.tsx     # Tab 1: Map, Fleet Sizer, CAPEX/m² math & Impact
│   ├── ForecastWorkspace.tsx     # Tab 2: 48h scheduler, solar/battery sim & live fail-safe test
│   ├── ForecastChart.tsx         # Interactive 48h solar/RH/PM10 SVG chart
│   ├── MethodologyView.tsx       # Tab 3: Backtest, sensitivity, testing, novelty & feasibility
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
    └── exportSchedule.ts         # CSV and wrapped PDF audit report exporters
```

---

## Benchmarks, Limitations & Licensing

- **Published datasheet cross-check (`26.7°C, 60% RH`):** Compared against `mahawa.ae` / `watergen.com` standard specs, NADA's yield is conservative (`-15.3%` on GEN-L vs. `3,600 L/d`), and the `0.30 kWh/L` Field toggle matches published `0.35–0.40 kWh/L` energy draw within `-3.5%` to `+10.3%`. Full multi-point chamber curves remain pending (`docs/OUTREACH_LOG.md`).
- **Abu Dhabi 5-gallon water benchmark (AED 0.42–0.63/L, checked 15 Dec 2026):** Al Ain Water (`alainwater.com`, AED 8–11), Oasis (`ouroasis.com`, AED 11), and Mai Dubai (AED 10–12) per 18.9 L jug (Masafi's 4-gal / 15.14 L jug at AED 13.50–18.50 is excluded).
- **Cost scope:** LCOW uses straight-line amortization (10 yr AWG/PV, 7 yr battery, 0% discount) + 4%/yr base O&M. It excludes dedicated filter/UV/mineral cartridge swaps, lab water testing, PV dust washing, remote labor, and dust-lockout yield losses.
- **Licensing:** Uses Open-Meteo `CC-BY 4.0` non-commercial APIs for prototyping; production rollout transitions to Open-Meteo Commercial or UAE NCM feeds.

> **Disclaimer:** Independent student prototype built for Tatweer Hackathon 2026; not affiliated with or endorsed by Ma Hawa, Watergen, ADDC, or cited water suppliers. All trademarks and published specifications belong to their respective owners.
