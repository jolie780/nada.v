import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAwgModel } from "../src/lib/awgModels";
import { estimateHourlyAwgPerformance } from "../src/lib/psychrometrics";
import { runOptimalAwgSchedule, type RawForecastHour } from "../src/lib/scheduler";

const genny = getAwgModel("genny-30");
const genM1 = getAwgModel("gen-m1");

// 1. Reference Point Check: 30°C, 80% RH, 0m ASL -> ~9.17 L/h and 0.20 kWh/L (5.0 L/kWh)
const ref = estimateHourlyAwgPerformance(30, 80, 0, genM1);
assert.equal(ref.eligible, true);
assert.ok(Math.abs(ref.dewPointC - 26.2) <= 0.2, `Expected Td ~26.2, got ${ref.dewPointC}`);
assert.ok(Math.abs(ref.litersPerHour - 220 / 24) <= 0.1, `Expected ~9.17 L/h, got ${ref.litersPerHour}`);
assert.ok(Math.abs(ref.secKwhPerLiter - 0.2) <= 0.005, `Expected SEC ~0.20, got ${ref.secKwhPerLiter}`);
assert.ok(Math.abs(ref.litersPerKwh - 5.0) <= 0.1, `Expected 5.0 L/kWh, got ${ref.litersPerKwh}`);

// 2. GENNY Cutoff Check: 18°C, 35% RH -> below 20°C and 40% RH
const below = estimateHourlyAwgPerformance(18, 35, 135, genny);
assert.equal(below.eligible, false);
assert.equal(below.litersPerHour, 0);

// 3. Hot Dry Penalty Check: 40°C, 22% RH -> much lower L/kWh than 30°C, 80% RH
const hotDry = estimateHourlyAwgPerformance(40, 22, 135, genM1);
assert.equal(hotDry.eligible, true);
assert.ok(hotDry.litersPerKwh < ref.litersPerKwh * 0.6, `Expected hot/dry penalty, got ${hotDry.litersPerKwh}`);

// 4. Dust Lockout + Knapsack Efficiency Gain Check on Real Cached Mezaira'a Forecast + Synthetic Dust Spike
const cachedRaw = JSON.parse(
  readFileSync(join(process.cwd(), "src", "data", "cachedForecast.json"), "utf-8")
) as { elevationM: number; hours: RawForecastHour[] };

const testHours: RawForecastHour[] = cachedRaw.hours.map((h, idx) =>
  idx === 5 ? { ...h, pm10: 145 } : h
);

const sched = runOptimalAwgSchedule(testHours, cachedRaw.elevationM, genM1, 10, 100);
assert.equal(sched.hours[5].status, "DUST_LOCKOUT");
assert.ok(sched.smart.dustLockoutHours >= 1, "Expected at least 1 dust lockout hour");
assert.ok(
  sched.smart.avgLitersPerKwh >= sched.naive.avgLitersPerKwh,
  `Expected smart L/kWh (${sched.smart.avgLitersPerKwh}) >= naive (${sched.naive.avgLitersPerKwh})`
);

console.log("ALL VERIFICATION TESTS PASSED:");
console.log(`  Ref (30C, 80% RH): ${ref.litersPerHour} L/h @ ${ref.litersPerKwh} L/kWh (Td=${ref.dewPointC}C)`);
console.log(`  Hot/Dry (40C, 22% RH): ${hotDry.litersPerHour} L/h @ ${hotDry.litersPerKwh} L/kWh`);
console.log(
  `  Mezaira'a 48h Test: Smart=${sched.smart.totalLiters}L (${sched.smart.avgLitersPerKwh} L/kWh) vs Naive=${sched.naive.totalLiters}L (${sched.naive.avgLitersPerKwh} L/kWh), DustLock=${sched.smart.dustLockoutHours}h`
);
