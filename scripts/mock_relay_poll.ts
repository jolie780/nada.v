/**
 * NADA Mock Smart-Relay / Contactor Client Simulator
 *
 * Demonstrates closed-loop hardware polling of GET /api/schedule AND verifies
 * offline fail-safe fallback to LOCAL_FIXED_NIGHT_TIMER (00:00-06:00 Asia/Dubai).
 *
 * Usage:
 *   node .tmp_verify/scripts/mock_relay_poll.js --offline-test
 *   node .tmp_verify/scripts/mock_relay_poll.js http://localhost:3000/api/schedule
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAwgModel } from "../src/lib/awgModels";
import { buildSmartRelayPayload, type RelayFailsafePolicy } from "../src/lib/automationExport";
import { runOptimalAwgSchedule, type RawForecastHour } from "../src/lib/scheduler";

function evaluateOfflineFailsafe(
  localHourDubai: number,
  policy: RelayFailsafePolicy
): "ON" | "OFF" {
  assert.equal(policy.offlineFallbackMode, "LOCAL_FIXED_NIGHT_TIMER");
  // Fallback window 00:00-06:00 local time
  return localHourDubai >= 0 && localHourDubai < 6 ? "ON" : "OFF";
}

async function main() {
  const args = process.argv.slice(2);
  const offlineTest = args.includes("--offline-test") || args.length === 0;
  const endpoint = args.find((a) => a.startsWith("http"));

  if (endpoint) {
    try {
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      console.log(
        `[LIVE POLL OK] site=${payload.location?.name} relayStateNow=${payload.relayStateNow} failsafe=${payload.failsafePolicy?.offlineFallbackMode}`
      );
      return;
    } catch (err) {
      console.warn(
        `[LIVE POLL UNREACHABLE: ${(err as Error).message}] Engaging fail-safe fallback...`
      );
      const dubaiHour = new Date(Date.now() + 4 * 3600 * 1000).getUTCHours();
      const state = evaluateOfflineFailsafe(dubaiHour, {
        offlineFallbackMode: "LOCAL_FIXED_NIGHT_TIMER",
        fallbackWindowLocal: "00:00-06:00 Asia/Dubai",
        stalePayloadTimeoutMinutes: 180,
        rationale: "Offline failsafe",
      });
      console.log(`[FAIL-SAFE ACTIVE] Dubai hour=${dubaiHour}:00 -> Contactor=${state}`);
      return;
    }
  }

  if (offlineTest) {
    const cachedRaw = JSON.parse(
      readFileSync(join(process.cwd(), "src", "data", "cachedForecast.json"), "utf-8")
    ) as { elevationM: number; hours: RawForecastHour[] };
    const genM1 = getAwgModel("gen-m1");
    const sched = runOptimalAwgSchedule(
      cachedRaw.hours,
      cachedRaw.elevationM,
      genM1,
      10,
      100
    );
    const payload = buildSmartRelayPayload(
      "Mezaira'a (Liwa Oasis)",
      23.1435,
      53.7881,
      genM1,
      100,
      sched
    );

    assert.equal(payload.schemaVersion, "nada.relay.v2");
    assert.equal(payload.failsafePolicy.offlineFallbackMode, "LOCAL_FIXED_NIGHT_TIMER");
    assert.equal(evaluateOfflineFailsafe(2, payload.failsafePolicy), "ON");
    assert.equal(evaluateOfflineFailsafe(14, payload.failsafePolicy), "OFF");

    console.log("MOCK RELAY POLL + FAIL-SAFE SIMULATION PASSED:");
    console.log(`  Schema: ${payload.schemaVersion}, Current Hour Relay: ${payload.relayStateNow}`);
    console.log(
      `  Offline Fail-Safe Policy: ${payload.failsafePolicy.offlineFallbackMode} (${payload.failsafePolicy.fallbackWindowLocal}, timeout=${payload.failsafePolicy.stalePayloadTimeoutMinutes}m)`
    );
    console.log("  Simulated Wi-Fi Outage -> 02:00 Dubai: ON, 14:00 Dubai: OFF");
  }
}

main();
