import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSmartRelayPayload } from "../src/lib/automationExport";
import { getAwgModel } from "../src/lib/awgModels";
import {
  computeEqualCapexPvOnlyKwp,
  computeLcowBreakdown,
  computeSensitivityMatrix,
} from "../src/lib/economics";
import { estimateHourlyAwgPerformance } from "../src/lib/psychrometrics";
import {
  computeWaterEnergyTradeoffCurve,
  runOptimalAwgSchedule,
  type RawForecastHour,
} from "../src/lib/scheduler";
import {
  recommendOffGridSystem,
  simulateOffGridSolarVsNightShift,
} from "../src/lib/solarSizing";
import type { AtlasDataset } from "../src/lib/types";

const genny = getAwgModel("genny-30");
const genM1 = getAwgModel("gen-m1");

// 1. Reference Point Check: 30°C, 80% RH, 0m ASL -> ~9.17 L/h @ 5.0 L/kWh, ramp=1, ±15% band
const ref = estimateHourlyAwgPerformance(30, 80, 0, genM1);
assert.equal(ref.eligible, true);
assert.equal(ref.rampFactor, 1);
assert.ok(Math.abs(ref.dewPointC - 26.2) <= 0.2, `Expected Td ~26.2, got ${ref.dewPointC}`);
assert.ok(Math.abs(ref.litersPerHour - 220 / 24) <= 0.1, `Expected ~9.17 L/h, got ${ref.litersPerHour}`);
assert.ok(Math.abs(ref.litersPerKwh - 5.0) <= 0.1, `Expected 5.0 L/kWh, got ${ref.litersPerKwh}`);
assert.ok(ref.litersLow < ref.litersPerHour && ref.litersPerHour < ref.litersHigh);

// 2. Smooth Ramp Behavior above cutoff (16.0°C, 85% RH -> rampFactor strictly between 0 and 1)
const nearCutoff = estimateHourlyAwgPerformance(16.0, 85, 135, genM1);
assert.equal(nearCutoff.eligible, true);
assert.ok(
  nearCutoff.rampFactor > 0.5 && nearCutoff.rampFactor < 1.0,
  `Expected smooth rampFactor between 0.5 and 1.0, got ${nearCutoff.rampFactor}`
);

// 3. Strictly 0 L/h below cutoff
const below = estimateHourlyAwgPerformance(18, 35, 135, genny);
assert.equal(below.eligible, false);
assert.equal(below.litersPerHour, 0);

// 4. Equal-Energy & Dust Lockout Check on Real Mezaira'a 48h Forecast (with synthetic midday high-PM10 hour)
const cachedRaw = JSON.parse(
  readFileSync(join(process.cwd(), "src", "data", "cachedForecast.json"), "utf-8")
) as { elevationM: number; hours: RawForecastHour[] };

assert.ok(cachedRaw.hours.every((h) => typeof h.solarWm2 === "number"), "Expected solarWm2 on all cached hours");

const testHours: RawForecastHour[] = cachedRaw.hours.map((h, idx) =>
  idx === 12 ? { ...h, pm10: 145 } : h
);

const sched = runOptimalAwgSchedule(testHours, cachedRaw.elevationM, genM1, 12, 100);
assert.equal(sched.hours[12].status, "DUST_LOCKOUT");
assert.ok(
  sched.smart.totalLiters >= sched.naiveEqualEnergy.totalLiters,
  `Expected smart totalLiters (${sched.smart.totalLiters}) >= equal-energy naive (${sched.naiveEqualEnergy.totalLiters})`
);
assert.ok(
  sched.smart.avgLitersPerKwh >= sched.naiveEqualEnergy.avgLitersPerKwh,
  `Expected smart L/kWh (${sched.smart.avgLitersPerKwh}) >= equal-energy naive (${sched.naiveEqualEnergy.avgLitersPerKwh})`
);

assert.ok(
  Math.abs(sched.fixedNightTimer.totalKwh - sched.smart.totalKwh) <= 0.2,
  `Expected fixedNightTimer kWh (${sched.fixedNightTimer.totalKwh}) to match smart kWh (${sched.smart.totalKwh})`
);

const curve = computeWaterEnergyTradeoffCurve(testHours, cachedRaw.elevationM, genM1, 100);
assert.equal(curve[0].budgetKwhPerDay, 0);
assert.equal(curve[0].nadaLiters, 0);
assert.equal(curve[0].naiveEqualEnergyLiters, 0);
assert.ok(
  curve.every((pt) => pt.nadaLiters >= pt.naiveEqualEnergyLiters),
  "Expected NADA Pareto curve >= Equal-Energy daytime baseline at every budget step"
);

// 5. Economics & Equal-CAPEX Off-Grid Solar + Battery Night-Shift Check
const eqPv = computeEqualCapexPvOnlyKwp(4.5, 18);
assert.ok(eqPv > 4.5, `Expected equal-CAPEX PV-only (${eqPv} kWp) > 4.5 kWp`);
const econTest = computeLcowBreakdown({
  awgUnits: 1,
  modelId: "gen-m1",
  pvKwp: 4.5,
  batteryKwh: 18,
  annualLiters: 19225,
  annualKwh: 6140,
});
assert.ok(Number.isFinite(econTest.offGridLcowAedPerL) && econTest.offGridLcowAedPerL > 0);
assert.ok(Number.isFinite(econTest.gridLcowAedPerL) && econTest.gridLcowAedPerL > 0);

const solarRes = simulateOffGridSolarVsNightShift(
  cachedRaw.hours,
  cachedRaw.elevationM,
  genM1,
  4.5,
  18,
  150
);
assert.ok(
  solarRes.equalCapexPvOnlyKwp > 4.5,
  `Expected solarRes.equalCapexPvOnlyKwp (${solarRes.equalCapexPvOnlyKwp}) > 4.5`
);
assert.ok(
  Number.isFinite(solarRes.gainVsEqualCapexPvOnlyPct) &&
    Number.isFinite(solarRes.batteryFixedTimerLiters) &&
    solarRes.batteryFixedTimerLiters > 0 &&
    Number.isFinite(solarRes.forecastVsTimerOnBatteryPct),
  "Expected finite equal-CAPEX & batteryFixedTimer comparison metrics"
);

const relayPayload = buildSmartRelayPayload(
  "Mezaira'a (Liwa Oasis)",
  23.1435,
  53.7881,
  genM1,
  150,
  sched
);
assert.equal(relayPayload.schemaVersion, "nada.relay.v2");
assert.equal(relayPayload.failsafePolicy.offlineFallbackMode, "LOCAL_FIXED_NIGHT_TIMER");
assert.ok(relayPayload.failsafePolicy.rationale.includes("~95%"));

// 6. Verify 20-site Atlas Backtest, 8,760h Fair Counterfactuals, Dust Quantification & Sensitivity
const atlas = JSON.parse(
  readFileSync(join(process.cwd(), "src", "data", "alDhafraAtlas.json"), "utf-8")
) as AtlasDataset;
assert.equal(atlas.sites.length, 20);
const lcows8760: number[] = [];
const gridLcows8760: number[] = [];
for (const s of atlas.sites) {
  assert.ok(s.backtest.oracleCapturePct > 90 && s.backtest.oracleCapturePct < 100);
  assert.ok(s.backtest.fixedTimerOracleCapturePct > 90 && s.backtest.fixedTimerOracleCapturePct < 100);
  assert.ok(s.nighttimeMeanRhPct > s.daytimeMeanRhPct, `Expected night RH > day RH on ${s.id}`);
  assert.ok(s.offGridAnnual8760 && Number.isFinite(s.offGridAnnual8760.annualOffGridLcowAedPerL));
  assert.ok(s.dustStats && s.dustStats.hoursAbove150 > 0, `Expected CAMS dust stats on ${s.id}`);
  lcows8760.push(s.offGridAnnual8760!.annualOffGridLcowAedPerL);
  gridLcows8760.push(s.offGridAnnual8760!.annualGridLcowAedPerL);
}
assert.equal(Math.min(...gridLcows8760).toFixed(2), "0.20");
assert.equal(Math.max(...gridLcows8760).toFixed(2), "0.56");

if (atlas.archivedForecastBacktest) {
  assert.ok(
    atlas.archivedForecastBacktest.realForecastCapturePct > 90 &&
      atlas.archivedForecastBacktest.realForecastCapturePct < 100,
    `Expected strict <100% truth-scored oracle capture, got ${atlas.archivedForecastBacktest.realForecastCapturePct}%`
  );
}

const sensMatrix = computeSensitivityMatrix(atlas.sites, 1.0);
assert.equal(sensMatrix.length, 7);
const baseRow = sensMatrix[0];
const coil6Row = sensMatrix.find((r) => r.id === "coil-6c")!;
const coil9Row = sensMatrix.find((r) => r.id === "coil-9c")!;
assert.ok(coil6Row && coil9Row, "Expected coil-6c and coil-9c rows");
assert.ok(
  coil9Row.shahLcowAedPerL / baseRow.shahLcowAedPerL >
    coil9Row.dalmaLcowAedPerL / baseRow.dalmaLcowAedPerL,
  "Expected warmer coil temperature T_coil=9C to penalize arid Shah proportionally more than coastal Dalma"
);
for (const row of sensMatrix) {
  assert.ok(
    row.rankPreservedPct >= 80,
    `Expected >=80% site ranking stability in scenario ${row.id}, got ${row.rankPreservedPct}%`
  );
}

const mez = atlas.sites.find((s) => s.id === "mezairaa")!;
const dal = atlas.sites.find((s) => s.id === "dalma")!;
const dalPvBeatsBatPct =
  Math.round(
    (((dal.offGridAnnual8760?.equalCapexMultiUnitPvOnlyLiters ?? 0) -
      (dal.offGridAnnual8760?.batteryFixedTimerLiters ?? 0)) /
      Math.max(1, dal.offGridAnnual8760?.batteryFixedTimerLiters ?? 1)) *
      1000
  ) / 10;
assert.ok(
  Math.abs(dalPvBeatsBatPct - 17.9) <= 0.2,
  `Expected Dalma 4x PV-only advantage over batteries ~17.9%, got ${dalPvBeatsBatPct}%`
);
assert.equal(dal.offGridAnnual8760?.batteryVsMultiUnitPvPct, -15.2);
const fleet02 = recommendOffGridSystem(150, mez, genM1, 0.2);
const fleet04 = recommendOffGridSystem(150, mez, genM1, 0.4);
assert.ok(
  Math.abs(
    fleet02.awgCapexAed + fleet02.pvCapexAed + fleet02.batteryCapexAed - fleet02.estimatedCapexAed
  ) <= 3,
  "Expected CAPEX breakdown components to sum cleanly to total CAPEX"
);
assert.ok(fleet02.pvAreaM2 > 0, "Expected positive solar array m2 footprint");
assert.ok(
  fleet04.recommendedPvKwp > fleet02.recommendedPvKwp &&
    fleet04.recommendedBatteryKwh > fleet02.recommendedBatteryKwh &&
    fleet04.estimatedOffGridLcowAedPerL > fleet02.estimatedOffGridLcowAedPerL &&
    fleet04.estimatedGridLcowAedPerL > fleet02.estimatedGridLcowAedPerL,
  "Expected 0.40 kWh/L power stress to strictly increase PV, battery, and LCOW"
);

// 7. Cross-check against published Ma Hawa / Watergen standard test point (26.7°C, 60% RH, 0m ASL)
const genL = getAwgModel("gen-l");
const stdGenL = estimateHourlyAwgPerformance(26.7, 60, 0, genL);
const stdGenLDaily = Math.round(stdGenL.litersPerHour * 24);
assert.ok(
  stdGenLDaily > 2700 && stdGenLDaily < 4200,
  `Expected conservative GEN-L yield near 3,600 L/d at 26.7C/60% RH, got ${stdGenLDaily}`
);
const fieldSecGenL = Math.round(stdGenL.secKwhPerLiter * 1.5 * 1000) / 1000;
assert.ok(
  fieldSecGenL > 0.3 && fieldSecGenL < 0.41,
  `Expected 0.30 Field SEC near published 0.35 kWh/L at 26.7C/60% RH, got ${fieldSecGenL}`
);

console.log("ALL V5.4 VERIFICATION TESTS PASSED:");
console.log(`  Ref (30C, 80% RH): ${ref.litersPerHour} L/h (${ref.litersLow}-${ref.litersHigh} L/h) @ ${ref.litersPerKwh} L/kWh`);
console.log(`  Published Std Cross-Check GEN-L (26.7C, 60% RH): ${stdGenLDaily} L/d vs 3,600 L/d published | Field SEC=${fieldSecGenL} kWh/L vs 0.350 published`);
console.log(`  Smooth Ramp (16C, 85% RH): ramp=${nearCutoff.rampFactor}, yield=${nearCutoff.litersPerHour} L/h`);
console.log(
  `  48h Solar Dispatch (4.5kWp+18kWh): PV-Only=${solarRes.equalCapexPvOnlyLiters}L | Bat+Timer=${solarRes.batteryFixedTimerLiters}L | Bat+NADA=${solarRes.nightShiftLiters}L (${solarRes.forecastVsTimerOnBatteryPct}% vs Timer)`
);
console.log(
  `  Mezaira'a 150 L/d Stress (0.20->0.40 kWh/L): PV ${fleet02.recommendedPvKwp}->${fleet04.recommendedPvKwp} kWp (~${fleet04.pvAreaM2} m2), Bat ${fleet02.recommendedBatteryKwh}->${fleet04.recommendedBatteryKwh} kWh, LCOW AED ${fleet02.estimatedOffGridLcowAedPerL.toFixed(2)}->${fleet04.estimatedOffGridLcowAedPerL.toFixed(2)}/L`
);
console.log(
  `  Atlas 20-site 8,760h LCOW ranges: Grid AED ${Math.min(...gridLcows8760).toFixed(2)}-${Math.max(...gridLcows8760).toFixed(2)}/L | Off-Grid AED ${Math.min(...lcows8760).toFixed(2)}-${Math.max(...lcows8760).toFixed(2)}/L`
);
console.log(
  `  Dalma Fair Counterfactual: Bat+Timer vs 4xPV=${dal.offGridAnnual8760?.batteryVsMultiUnitPvPct}% (4x PV-only leads by +${dalPvBeatsBatPct}%)`
);
console.log(
  `  Uniform SEC 0.20->0.40 kWh/L: Dalma ${baseRow.dalmaLcowAedPerL}->${sensMatrix[2].dalmaLcowAedPerL}, Mezaira'a ${baseRow.mezairaaLcowAedPerL}->${sensMatrix[2].mezairaaLcowAedPerL} (${sensMatrix[2].rankNoteEn})`
);
console.log(
  `  Non-Uniform T_coil=2.5C->9.0C: Dalma ${baseRow.dalmaLcowAedPerL}->${coil9Row.dalmaLcowAedPerL} vs Shah ${baseRow.shahLcowAedPerL}->${coil9Row.shahLcowAedPerL} (Rank=${coil9Row.rankPreservedPct}%)`
);
if (atlas.archivedForecastBacktest) {
  const hf = atlas.archivedForecastBacktest;
  console.log(
    `  Truth-Scored ${hf.leadTimeLabel} (${hf.period}, ${hf.daysEvaluated}d @ ${hf.budgetKwhPerDay} kWh/d): RealFC=${hf.realForecastCapturePct}% vs Timer=${hf.fixedTimerCapturePct}% (+${hf.gainVsFixedTimerPct}% vs Timer, +${hf.gainVsNaiveDaytimePct}% vs Day)`
  );
}
console.log(
  `  8,760h Multi-Unit Fair Counterfactual: Dalma Bat+Timer=${dal.offGridAnnual8760?.batteryFixedTimerLiters}L vs 4xPV=${dal.offGridAnnual8760?.equalCapexMultiUnitPvOnlyLiters}L (${dal.offGridAnnual8760?.batteryVsMultiUnitPvPct}%) | Mezaira'a Bat+Timer=${mez.offGridAnnual8760?.batteryFixedTimerLiters}L vs 4xPV=${mez.offGridAnnual8760?.equalCapexMultiUnitPvOnlyLiters}L (+${mez.offGridAnnual8760?.batteryVsMultiUnitPvPct}%)`
);
