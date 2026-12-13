import type { AwgModelSpec } from "./awgModels";

/**
 * Standard ASHRAE / Magnus-Tetens Moist-Air Thermodynamics for Atmospheric Water Generation.
 * Zero invented multipliers: derived from barometric pressure, saturation vapor pressure,
 * humidity ratio difference (ΔW), and moist-air enthalpy-to-moisture ratio (Δh / ΔW).
 */

export const COIL_TEMP_C = 2.5; // Above-freezing DX evaporator surface temperature

export function barometricPressureKpa(elevationM: number): number {
  const z = Math.max(0, elevationM);
  return 101.325 * Math.pow(1.0 - 2.25577e-5 * z, 5.25588);
}

export function saturationVaporPressureKpa(tempC: number): number {
  return 0.61078 * Math.exp((17.2694 * tempC) / (tempC + 237.3));
}

export function dewPointC(tempC: number, rhPct: number): number {
  const rh = Math.max(1.0, Math.min(100.0, rhPct));
  const gamma = Math.log(rh / 100.0) + (17.2694 * tempC) / (tempC + 237.3);
  return (237.3 * gamma) / (17.2694 - gamma);
}

export function humidityRatioKgPerKg(
  tempC: number,
  rhPct: number,
  pressureKpa: number
): number {
  const rhFrac = Math.max(0, Math.min(100, rhPct)) / 100.0;
  const e = rhFrac * saturationVaporPressureKpa(tempC);
  return (0.621945 * e) / Math.max(1.0, pressureKpa - e);
}

export function absHumidityGm3(tempC: number, rhPct: number): number {
  const rhFrac = Math.max(0, Math.min(100, rhPct)) / 100.0;
  const ePa = rhFrac * saturationVaporPressureKpa(tempC) * 1000.0;
  const rv = 461.5; // Specific gas constant for water vapor [J/(kg·K)]
  return (ePa / (rv * (tempC + 273.15))) * 1000.0;
}

export function moistAirEnthalpyKjPerKg(tempC: number, wKgPerKg: number): number {
  return 1.006 * tempC + wKgPerKg * (2501.0 + 1.86 * tempC);
}

// Precompute thermodynamic reference at standard AWG test point: 30°C, 80% RH, 0 m ASL
const P_REF = barometricPressureKpa(0);
const W_REF_IN = humidityRatioKgPerKg(30.0, 80.0, P_REF);
const W_REF_COIL = humidityRatioKgPerKg(COIL_TEMP_C, 100.0, P_REF);
const H_REF_IN = moistAirEnthalpyKjPerKg(30.0, W_REF_IN);
const H_REF_COIL = moistAirEnthalpyKjPerKg(COIL_TEMP_C, W_REF_COIL);
export const DW_REF = W_REF_IN - W_REF_COIL;
export const DH_DW_REF = (H_REF_IN - H_REF_COIL) / DW_REF;

export interface HourlyAwgEstimate {
  eligible: boolean;
  reasonIfIneligible: "NONE" | "TEMP_BELOW_MIN" | "RH_BELOW_MIN" | "DEWPOINT_BELOW_COIL";
  litersPerHour: number;
  kwhPerHour: number;
  secKwhPerLiter: number;
  litersPerKwh: number;
  dewPointC: number;
  absHumidityGm3: number;
}

export function estimateHourlyAwgPerformance(
  tempC: number,
  rhPct: number,
  elevationM: number,
  model: AwgModelSpec
): HourlyAwgEstimate {
  const td = dewPointC(tempC, rhPct);
  const absH = absHumidityGm3(tempC, rhPct);

  if (tempC < model.minTempC) {
    return {
      eligible: false,
      reasonIfIneligible: "TEMP_BELOW_MIN",
      litersPerHour: 0,
      kwhPerHour: 0,
      secKwhPerLiter: 0,
      litersPerKwh: 0,
      dewPointC: Math.round(td * 10) / 10,
      absHumidityGm3: Math.round(absH * 10) / 10,
    };
  }
  if (rhPct < model.minRhPct) {
    return {
      eligible: false,
      reasonIfIneligible: "RH_BELOW_MIN",
      litersPerHour: 0,
      kwhPerHour: 0,
      secKwhPerLiter: 0,
      litersPerKwh: 0,
      dewPointC: Math.round(td * 10) / 10,
      absHumidityGm3: Math.round(absH * 10) / 10,
    };
  }
  if (td <= COIL_TEMP_C + 0.5) {
    return {
      eligible: false,
      reasonIfIneligible: "DEWPOINT_BELOW_COIL",
      litersPerHour: 0,
      kwhPerHour: 0,
      secKwhPerLiter: 0,
      litersPerKwh: 0,
      dewPointC: Math.round(td * 10) / 10,
      absHumidityGm3: Math.round(absH * 10) / 10,
    };
  }

  const pKpa = barometricPressureKpa(elevationM);
  const wIn = humidityRatioKgPerKg(tempC, rhPct, pKpa);
  const wCoil = humidityRatioKgPerKg(COIL_TEMP_C, 100.0, pKpa);
  const dw = wIn - wCoil;

  if (dw <= 0.0003) {
    return {
      eligible: false,
      reasonIfIneligible: "DEWPOINT_BELOW_COIL",
      litersPerHour: 0,
      kwhPerHour: 0,
      secKwhPerLiter: 0,
      litersPerKwh: 0,
      dewPointC: Math.round(td * 10) / 10,
      absHumidityGm3: Math.round(absH * 10) / 10,
    };
  }

  const hIn = moistAirEnthalpyKjPerKg(tempC, wIn);
  const hCoil = moistAirEnthalpyKjPerKg(COIL_TEMP_C, wCoil);
  const dh = Math.max(0.1, hIn - hCoil);

  const ratedLitersPerHour = model.ratedLitersPerDay / 24.0;
  const litersPerHour = Math.min(
    ratedLitersPerHour * 1.25,
    ratedLitersPerHour * (dw / DW_REF)
  );

  // Specific Energy Consumption scales with sensible+latent enthalpy per kg water condensed
  const rawSec = model.ratedSecKwhPerL * ((dh / dw) / DH_DW_REF);
  const secKwhPerLiter = Math.max(0.14, Math.min(1.2, rawSec));
  const kwhPerHour = litersPerHour * secKwhPerLiter;
  const litersPerKwh = kwhPerHour > 0 ? litersPerHour / kwhPerHour : 0;

  return {
    eligible: true,
    reasonIfIneligible: "NONE",
    litersPerHour: Math.round(litersPerHour * 100) / 100,
    kwhPerHour: Math.round(kwhPerHour * 1000) / 1000,
    secKwhPerLiter: Math.round(secKwhPerLiter * 1000) / 1000,
    litersPerKwh: Math.round(litersPerKwh * 100) / 100,
    dewPointC: Math.round(td * 10) / 10,
    absHumidityGm3: Math.round(absH * 10) / 10,
  };
}
