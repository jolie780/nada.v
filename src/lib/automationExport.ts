import type { AwgModelSpec } from "./awgModels";
import type { SchedulerResult } from "./scheduler";

export interface SmartRelayPayload {
  schemaVersion: "nada.relay.v1";
  generatedAt: string;
  location: { name: string; lat: number; lon: number };
  unit: { id: string; name: string };
  pm10LockoutThresholdUgM3: number;
  relayStateNow: "ON" | "OFF";
  currentHourSummary: {
    time: string;
    status: string;
    tempC: number;
    rhPct: number;
    pm10: number;
    expectedLitersPerHr: number;
  } | null;
  nextTransition: {
    action: "TURN_ON" | "TURN_OFF" | "NONE";
    atTime: string | null;
    reason: string;
  };
  runWindows: Array<{
    startIso: string;
    endIso: string;
    expectedLiters: number;
    expectedKwh: number;
  }>;
  homeAssistantPollingHint: string;
}

export function buildSmartRelayPayload(
  siteName: string,
  lat: number,
  lon: number,
  model: AwgModelSpec,
  pm10Threshold: number,
  result: SchedulerResult
): SmartRelayPayload {
  const firstHour = result.hours[0] ?? null;
  const relayStateNow: "ON" | "OFF" =
    firstHour && firstHour.status === "SCHEDULED_ON" ? "ON" : "OFF";

  let nextTransition: SmartRelayPayload["nextTransition"] = {
    action: "NONE",
    atTime: null,
    reason: "No state change in 48h horizon",
  };

  for (let i = 1; i < result.hours.length; i++) {
    const isOn = result.hours[i].status === "SCHEDULED_ON";
    if ((relayStateNow === "OFF" && isOn) || (relayStateNow === "ON" && !isOn)) {
      nextTransition = {
        action: isOn ? "TURN_ON" : "TURN_OFF",
        atTime: result.hours[i].time,
        reason: isOn
          ? `Optimal clean-air window (${result.hours[i].rhPct}% RH, ${result.hours[i].pm10} ug/m3 PM10)`
          : result.hours[i].status,
      };
      break;
    }
  }

  return {
    schemaVersion: "nada.relay.v1",
    generatedAt: new Date().toISOString(),
    location: { name: siteName, lat, lon },
    unit: { id: model.id, name: model.name },
    pm10LockoutThresholdUgM3: pm10Threshold,
    relayStateNow,
    currentHourSummary: firstHour
      ? {
          time: firstHour.time,
          status: firstHour.status,
          tempC: firstHour.tempC,
          rhPct: firstHour.rhPct,
          pm10: firstHour.pm10,
          expectedLitersPerHr: firstHour.harvestedLiters,
        }
      : null,
    nextTransition,
    runWindows: result.windows.map((w) => ({
      startIso: w.startTime,
      endIso: w.endTime,
      expectedLiters: w.expectedLiters,
      expectedKwh: w.expectedKwh,
    })),
    homeAssistantPollingHint:
      "Poll GET /api/schedule every 15 minutes from a Shelly Pro / Tuya Wi-Fi relay or Modbus PLC and switch contactor on relayStateNow === 'ON'.",
  };
}
