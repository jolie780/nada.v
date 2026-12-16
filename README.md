# NADA (ندى)

**Al Dhafra AWG Siting Atlas, Equal-CAPEX Off-Grid Solar Sizer & Full-Year Water Economics.**

> *NADA tells Al Dhafra where to put Atmospheric Water Generators (AWGs), how much solar and battery they need, and what a liter will truly cost. We tested whether weather forecasting beats a simple `00:00–06:00` night timer — it barely does — so we built NADA around regional siting, equal-CAPEX solar+battery sizing, and full-year economics.*

---

## The Problem

1. **Extreme Microclimate Spread (`3.3×`):** Using 8,760 hours/site of 2025 ERA5 reanalysis, coastal islands (`Dalma 151.5 L/d`) produce over three times as much water per `GEN-M1` unit as deep desert dunes (`Shah 45.7 L/d`).
2. **Solar–Humidity Phase Mismatch:** Inland Al Dhafra solar irradiance peaks midday when desert air is driest (`25.7%` daytime RH vs. `55.3%` nighttime RH in Mezaira'a).
3. **Unrealistic Economic Comparisons:** Comparing unbuffered midday solar against retail bottles ignores two fairer benchmarks: buying **more AWG units + larger PV (0 kWh battery)** on coastal islands, and **delivered 5-gallon (18.9 L) dispensers** (`AED 0.42–0.63/L`) or grid power (`AED 0.22–0.54/L`).

## What NADA Does

1. **Dual Grid & Off-Grid Al Dhafra Atlas (`20 Sites × 8,760h ERA5`):**
   - Ranks coastal, island, oasis, and desert locations by full-year `2025` yield (`Dalma` → `Shah`), **ADDC grid LCOW (`AED 0.22–0.54/L` — beating or matching 5-gal delivery trucks with zero RO brine)**, and seasonal Winter/Summer off-grid solar LCOW (`AED 0.58–1.03/L` for 1× `GEN-M1 + 4.5 kWp PV + 18 kWh` battery, pre-lockout) alongside annual plastic PET bottle & RO brine displacement metrics.
2. **Full-Year 8,760h Fair Counterfactual Simulator:**
   - Compares identical community fleet CAPEX (`AED 281,100`) across three strategies:
     - **`4× GEN-M1 + 19.09 kWp PV-Only (0 kWh battery)`**
     - **`3× GEN-M1 + 13.5 kWp PV + 54 kWh Battery + Dumb 00:00–06:00 Timer`**
     - **`3× GEN-M1 + 13.5 kWp PV + 54 kWh Battery + Forecast Dispatch`**
   - **Paired empirical finding:** Inland at **Mezaira'a**, moving power to night via batteries + a simple `00–06` timer doubles equal-CAPEX output (`45,035 vs 22,041 L/yr`, **`+104.3%`**). On humid **Dalma Island**, the result **reverses** (`73,436 vs 86,604 L/yr`, **`-15.2%`**) — buying a 4th AWG + midday PV beats buying batteries because daytime RH is already ~67%.
3. **Truth-Scored 24h Backtest (Mezaira'a, H2 2025) & Non-Uniform Coil Sensitivity:**
   - Schedules hours using Open-Meteo `previous_day1` (`24h-ahead`, **Mezaira'a, H2 2025 — single site, 184 days**, `MAE_T = 1.1°C`, `MAE_RH = 5.9%`) and scores water **strictly against ERA5 truth** under a binding `10.0 kWh/day` cap (`97.1%` vs `94.9%` fixed night timer, `+2.4%` vs timer, `+28.1%` vs daytime).
   - Stress-tests both uniform scaling (`0.20 → 0.40 kWh/L`, `±25%` CAPEX — where site ranking is trivially insensitive) and **non-uniform evaporator coil temperature shifts (`T_coil = 6.0°C` and `9.0°C`)**, which penalize arid desert sites faster than humid Gulf islands.
4. **Dust-Storm Safety Guard & Offline Fail-Safe Control Loop (`/api/schedule`):**
   - Quantifies 2025 CAMS `PM₁₀` lockout trade-offs across all 20 sites (`1,892–3,890 h/yr ≥100 µg/m³` — forfeiting `19.1%` of water in Mezaira'a — vs a `150 µg/m³` storm cutoff pausing `609h` in Mezaira'a) and exposes `/api/schedule` (`schemaVersion: "nada.relay.v2"`) with a **`LOCAL_FIXED_NIGHT_TIMER (00:00–06:00 Asia/Dubai)`** offline fail-safe verified via `scripts/mock_relay_poll.ts`.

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

## Target Market Fit, Financial Exclusions & Disclosures

- **Target Segment:** **Remote off-grid locations without municipal grid power or regular 5-gallon delivery** — specifically seasonal Liwa/Tal Moreeb desert camps, remote off-grid farms and outposts without grid access, outer Gulf islands, and remote environmental/field outposts currently relying on retail bottled water (`AED 1.00–2.00/L`). Wherever grid power (`AED 0.22–0.54/L`) or Abu Dhabi 18.9 L 5-gallon dispenser delivery (`AED 0.42–0.63/L`, Al Ain `alainwater.com` AED 8–11, Oasis `ouroasis.com` AED 11, Mai Dubai AED 10–12 per 18.9 L jug, checked 15 Dec 2026) reaches, inland solar-battery AWGs (`AED 0.76–1.03/L`) are not cost-competitive.
- **LCOW Exclusions & Physics Calibration:** LCOW uses straight-line amortization (`0%` discount rate) and indicative AWG estimates (**Ma Hawa performance curve: requested, pending**). Beyond a generic `4%/yr` O&M allowance, LCOW excludes dedicated cartridge replacements, remineralization media, lab water-quality testing, and remote technician labor, as well as dust-lockout yield losses (`0` lockout hours in baseline LCOW).
- **Spatial Resolution & Licensing:** ERA5 (`~25 km`) and CAMS (`~40 km`) smooth coastal microclimates and local road plumes; the filter-life benefit of dust lockouts is unquantified and framed strictly as a storm safety option. Uses Open-Meteo non-commercial `CC-BY 4.0` APIs for prototyping; deployment upgrades to Open-Meteo Commercial or UAE NCM feeds.

---

## User Testing & Finals Iteration (Milestone 3 → v5.0)

Two external reviewers tested the live Vercel app ahead of the December 19 finals:
1. **Non-Technical Reviewer (2nd-Year Pharmacy University Student):** Grasped the siting + solar cost goal immediately and flagged three front-page trust gaps — unexplained acronyms (`AWG`, `LCOW`, `ERA5`), missing inline CAPEX/cost breakdown, and the question *"Is desert-air water safe to drink?"*
2. **Engineering / Technical Reviewer:** Validated pre-feasibility usefulness for AWG vendors and remote desert operators while requesting clearer sizing math (`4.5 kWp + 18 kWh`), solar panel space (`m²`), 40–50°C summer heat & electricity stress sensitivity, PV dust/battery assumptions, and front-page exclusion notes.

**What v5.0 shipped directly in response:**
- **Plain-English Glossary, Water-Safety & UAE Heat Drawer** + tap/click `?` `InfoTip` popovers on `AWG`, `LCOW`, `ERA5`, energy budgets, and dust lockouts.
- **Inline CAPEX & Sizing Math Card** on Tab 1 showing exact AED and `%` shares (`AWG Unit`, `Solar PV` + `~m²` footprint, `LiFePO₄ Battery`) and annualized math (`0%` discount, excluding cartridges, lab water testing, PV dust washing & storm lockouts).
- **Interactive Power Draw Stress Toggle (`0.20 / 0.30 / 0.40 kWh/L`)** and **Simple View vs. Engineering** table mode on Tab 1, **Published Ma Hawa / Watergen Spec Cross-Check (`26.7°C, 60% RH`: `-15.3%` conservative GEN-L yield, `0.30 Field` SEC within `-3.5%` to `+10.3%` of published `0.35–0.40 kWh/L`)**, an **interactive Offline Fail-Safe Relay simulator** in Tab 2, plus 10 core/UI bug fixes.
