import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAwgModel } from "../src/lib/awgModels";
import { computeEqualCapexPvOnlyKwp, computeLcowBreakdown } from "../src/lib/economics";
import { estimateHourlyAwgPerformance } from "../src/lib/psychrometrics";
import { runOptimalAwgSchedule, type RawForecastHour } from "../src/lib/scheduler";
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
  100
);
assert.ok(
  solarRes.equalCapexPvOnlyKwp > 4.5,
  `Expected solarRes.equalCapexPvOnlyKwp (${solarRes.equalCapexPvOnlyKwp}) > 4.5`
);
assert.ok(
  Number.isFinite(solarRes.gainVsEqualCapexPvOnlyPct) &&
    Number.isFinite(solarRes.lcowNightShiftAedPerL) &&
    Number.isFinite(solarRes.lcowEqualCapexPvOnlyAedPerL),
  "Expected finite equal-CAPEX comparison metrics"
);

// 6. Verify 20-site Atlas Backtest Fields (including Fixed Night Timer & LCOW range)
const atlas = JSON.parse(
  readFileSync(join(process.cwd(), "src", "data", "alDhafraAtlas.json"), "utf-8")
) as AtlasDataset;
assert.equal(atlas.sites.length, 20);
const lcows: number[] = [];
for (const s of atlas.sites) {
  assert.ok(s.backtest.oracleCapturePct > 90, `Expected >90% oracle capture on ${s.id}`);
  assert.ok(s.backtest.fixedTimerOracleCapturePct > 90, `Expected >90% fixed timer capture on ${s.id}`);
  assert.ok(s.nighttimeMeanRhPct > s.daytimeMeanRhPct, `Expected night RH > day RH on ${s.id}`);
  const rec = recommendOffGridSystem(s.annualAvgDailyLiters, s, genM1);
  lcows.push(rec.estimatedOffGridLcowAedPerL);
}

console.log("ALL V3.0 VERIFICATION TESTS PASSED:");
console.log(`  Ref (30C, 80% RH): ${ref.litersPerHour} L/h (${ref.litersLow}-${ref.litersHigh} L/h) @ ${ref.litersPerKwh} L/kWh`);
console.log(`  Smooth Ramp (16C, 85% RH): ramp=${nearCutoff.rampFactor}, yield=${nearCutoff.litersPerHour} L/h`);
console.log(
  `  Equal-Energy 48h (12 kWh/d): NADA=${sched.smart.totalLiters}L vs FixedTimer=${sched.fixedNightTimer.totalLiters}L (${sched.fixedNightTimer.deltaVsFixedTimerPct}%) vs Daytime=${sched.naiveEqualEnergy.totalLiters}L (+${sched.naiveEqualEnergy.extraWaterPct}%)`
);
console.log(
  `  Equal-CAPEX 48h (AED ${solarRes.totalCapexAed}): PV-Only(${solarRes.equalCapexPvOnlyKwp}kWp,0bat)=${solarRes.equalCapexPvOnlyLiters}L (AED ${solarRes.lcowEqualCapexPvOnlyAedPerL}/L) vs NADA(4.5kWp+18kWh)=${solarRes.nightShiftLiters}L (AED ${solarRes.lcowNightShiftAedPerL}/L, ${solarRes.gainVsEqualCapexPvOnlyPct}%)`
);
console.log(
  `  Atlas 20-site GEN-M1 Off-Grid LCOW range: AED ${Math.min(...lcows).toFixed(2)} - AED ${Math.max(...lcows).toFixed(2)} / L`
);
console.log(
  `  Mezaira'a 1-unit annual LCOW: Off-Grid AED ${econTest.offGridLcowAedPerL}/L, Grid AED ${econTest.gridLcowAedPerL}/L`
);
if (atlas.archivedForecastBacktest) {
  const hf = atlas.archivedForecastBacktest;
  console.log(
    `  Real Archived Forecast (${hf.period}, ${hf.daysEvaluated}d): RealFC=${hf.realForecastCapturePct}% vs Timer=${hf.fixedTimerCapturePct}% (${hf.gainVsFixedTimerPct}% vs Timer, +${hf.gainVsNaiveDaytimePct}% vs Day)`
  );
}
