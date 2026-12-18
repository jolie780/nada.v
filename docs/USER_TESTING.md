# Real User Testing Log (Evidence from Real Users)

**App Tested:** https://nada-v.vercel.app  
**Dates:** 15 & 18 December 2026 (2 Rounds: Milestone 3 → Finals Verification)  
**Method:** External testers opened the live deployed Vercel URL on their own devices (`Round 1` on `v4.2`; `Round 2` on `v5.3`) and answered structured usability questions:
1. *In one sentence, what does this tool do?*
2. *What was the most confusing moment?*
3. *Would you use this? For what, and who would pay?*
4. *Is the cost per liter believable? What would you compare it to?*
5. *What's missing that you expected?*

---

## Tester 1 — 2nd-Year Pharmacy University Student (Non-Technical Domain Check)

- **Core Comprehension:** Passed immediately — described NADA as *"decides where to install machines that produce water from the air and how much solar energy it needs… also about the cost"* and identified government organizations and environmental companies for hard-to-deliver areas.
- **Key Friction Discovered:**
  1. Unexplained technical acronyms (`AWG`, `LCOW`, `ERA5`) on the landing screen.
  2. Wanted to see what contributes to the cost before trusting the AED/L figure, comparing against bottled and 5-gallon delivery water.
  3. Asked a critical public-health domain question: **"Is water made of dusty desert air safe to drink?"**

---

## Tester 2 — External Engineering Reviewer (Technical Credibility Check)

- **Core Comprehension:** Passed immediately — identified remote AWG deployment evaluation and named AWG vendors, solar EPCs, municipalities, and desert businesses as buyers.
- **Key Friction Discovered:**
  1. Asked how NADA arrived at specific sizing outputs (e.g., `4.5 kWp` solar PV and `18 kWh` battery) without showing the formula up front.
  2. Wanted clearer visibility into battery efficiency and panel dust-soiling assumptions (`PR = 0.78`, heat derating).
  3. Noticed only in Tab 3 that dust-storm shutdowns and periodic filter replacements were excluded from baseline LCOW.

---

## Round 2 — Tester 3: Legal Counsel (Non-Technical Verification, 18 Dec 2026 on `v5.3`)

- **Core Comprehension:** Passed — stated he ***"understood most of it"*** right away, confirming that Round-1 plain-English guides, `InfoTip` definitions, and water-safety cards largely eliminated the acronym barrier for a non-technical reader.
- **Key Friction Discovered:**
  1. Flagged that ***"the toolbar with all those numbers, even when it's explained, is confusing for someone with no math and physics background"*** (specifically having `Target Demand`, `Ma Hawa Model`, `0.20 / 0.30 / 0.40 Power Draw Test`, and 5 dense physics/CAPEX/kWp KPI cards all shown at once on the main planner).

---

## Concrete Product Changes Shipped from Feedback (`v5.0` → `v5.4`)

| Friction Reported by Real Testers | Root UX/Engineering Cause | Shipped Code Change (`src/` + Commits) |
|---|---|---|
| Acronym overload (`AWG`, `LCOW`, `ERA5`) on landing screen | Expert labels shown without inline definitions | Added mobile bottom-sheet & desktop `InfoTip` popovers ([`src/components/InfoTip.tsx`](../src/components/InfoTip.tsx)) + collapsible Plain-English Beginner Guide (`7eb70f8`, `b2e8b2c`) |
| "Is desert-air water safe to drink?" | No filtration/sterilization context near cost cards | Added Section 2 Water Safety Guide on Tab 1 detailing `<2.5 µm` intake barrier, multi-stage filtration (`0.2 µm` + carbon), `UV-C`, and WHO/UAE mineral balancing (`7eb70f8`) |
| Unexplained `4.5 kWp` / `18 kWh` & cost opacity | Sizing math & CAPEX split hidden inside Tab 3 / code | Added inline 3-part stacked CAPEX bar (`AWG / PV / Battery`), PV `m²` (`5.5 m²/kWp`), and explicit sizing formulas right on Tab 1 & Tab 2 (`7eb70f8`) |
| Excluded filter swaps, lab tests & dust shutdowns hard to spot | Disclosed only in Tab 3 footer | Moved explicit 5-item exclusion notice directly beside Tab 1 LCOW breakdown + added live `0.20 / 0.30 / 0.40 kWh/L` UAE 40–50°C heat stress buttons (`7eb70f8`) |
| Dense 20-site table awkward on phones | Wide HTML table forced horizontal scrolling on small screens | Shipped dedicated mobile site cards (`< md`) + non-overflowing mobile navigation bar (`b2e8b2c`) |
| Cross-tab selection reset, Dalma card math sign (`+15.2%` vs `+17.9%`), PDF box overflow | Static UI copy & missing Tab 1→Tab 2 sync callback | Fixed in `v5.3` across [`page.tsx`](../src/app/page.tsx), [`AlDhafraAtlasView.tsx`](../src/components/AlDhafraAtlasView.tsx), and [`exportSchedule.ts`](../src/lib/exportSchedule.ts) |
| Round-2 Legal Counsel: top toolbar with all the numbers/physics still confusing even with tooltips | Engineering controls (`Ma Hawa Model`, `0.20/0.30/0.40` stress test, `kWp`/`kWh`/`PR`) mixed into default landing toolbar | Shipped unified **Simple View \| Engineering & Math** toggle in `v5.4`: Tab 1 opens in jargon-free **Simple View** (1 daily water slider, 1-sentence decision box, 3 plain summary cards) while keeping full formulas 1 click away, plus de-jargoned Hero/Tab-2 labels ([`AlDhafraAtlasView.tsx`](../src/components/AlDhafraAtlasView.tsx), [`ForecastWorkspace.tsx`](../src/components/ForecastWorkspace.tsx)) |
