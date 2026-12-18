import jsPDF from "jspdf";
import type { AwgModelSpec } from "./awgModels";
import type { SchedulerResult } from "./scheduler";
import type { SolarSizingResult } from "./solarSizing";

function buildSafeFileSlug(rawName: string): string {
  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "al-dhafra";
}

export function downloadScheduleCsv(
  siteName: string,
  modelName: string,
  result: SchedulerResult,
  fileSlugName?: string
): void {
  const header = [
    "Timestamp (Asia/Dubai)",
    "Status",
    "Temp (C)",
    "RH (%)",
    "Dew Point (C)",
    "Solar (W/m2)",
    "PM10 (ug/m3)",
    "Scheduled Fraction",
    "Harvested Water (L)",
    "Energy Used (kWh)",
    "Efficiency (L/kWh)",
  ].join(",");

  const rows = result.hours.map((h) =>
    [
      h.time,
      h.status,
      h.tempC,
      h.rhPct,
      h.dewPointC,
      h.solarWm2,
      h.pm10,
      h.scheduledFraction,
      h.harvestedLiters,
      h.usedKwh,
      h.litersPerKwh,
    ].join(",")
  );

  const csv = `# NADA Atmospheric Water Forecast & Schedule\n# Location: ${siteName}\n# Model: ${modelName}\n${header}\n${rows.join(
    "\n"
  )}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `NADA-Schedule-${buildSafeFileSlug(fileSlugName || siteName)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSchedulePdf(
  siteName: string,
  lat: number,
  lon: number,
  elevationM: number,
  model: AwgModelSpec,
  result: SchedulerResult,
  dataSourceLabel: string,
  solarSim?: SolarSizingResult,
  pvCostAedPerKwp = 3200,
  batteryCostAedPerKwh = 1350,
  annual8760OffGridLcow?: number
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = 210;

  doc.setFillColor(12, 45, 43);
  doc.rect(0, 0, W, 30, "F");
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 30, W, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("NADA - ATMOSPHERIC WATER RUN SCHEDULE & AUDIT", 14, 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(212, 180, 131);
  doc.text(
    `Al Dhafra Region, UAE  |  Solar-Psychrometric AWG Audit  |  Generated: ${new Date()
      .toISOString()
      .slice(0, 16)}Z`,
    14,
    21.5
  );

  let y = 40;
  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("1. SITE, UNIT & MODEL UNCERTAINTY DISCLOSURE", 14, y);

  y += 3.5;
  doc.setDrawColor(229, 227, 220);
  doc.setFillColor(248, 247, 244);
  doc.roundedRect(14, y, W - 28, 23, 1.5, 1.5, "FD");
  doc.setFontSize(8.8);
  doc.setFont("helvetica", "bold");
  doc.text(`Site: ${siteName}  (${lat.toFixed(4)} N, ${lon.toFixed(4)} E, ${elevationM} m ASL)`, 18, y + 6.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Unit: ${model.name} (${model.ratedLitersPerDay} L/day rated; smooth ramp >= ${model.minTempC}C, >= ${model.minRhPct}% RH; +/-15% uncertainty)`,
    18,
    y + 12.5
  );
  doc.text(`Data Basis: ${dataSourceLabel}`, 18, y + 18.5);

  y += 30;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("2. APPLES-TO-APPLES EQUAL-ENERGY AUDIT (IDENTICAL kWh BUDGET)", 14, y);

  y += 3.5;
  doc.setFillColor(12, 45, 43);
  doc.rect(14, y, W - 28, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.8);
  doc.text("METRIC (48 HOURS)", 17, y + 4.8);
  doc.text("NADA", 82, y + 4.8);
  doc.text("TIMER 00-06", 109, y + 4.8);
  doc.text("DAY SAME-kWh", 141, y + 4.8);
  doc.text("24/7 REF", 174, y + 4.8);

  y += 7;
  const compRows: Array<[string, string, string, string, string]> = [
    [
      "Water Harvested (L)",
      `${result.smart.totalLiters} L`,
      `${result.fixedNightTimer.totalLiters} L`,
      `${result.naiveEqualEnergy.totalLiters} L`,
      `${result.maxUnconstrained.totalLiters} L`,
    ],
    [
      "Electricity Consumed",
      `${result.smart.totalKwh} kWh`,
      `${result.fixedNightTimer.totalKwh} kWh`,
      `${result.naiveEqualEnergy.totalKwh} kWh`,
      `${result.maxUnconstrained.totalKwh} kWh`,
    ],
    [
      "Yield Efficiency (L/kWh)",
      `${result.smart.avgLitersPerKwh}`,
      `${result.fixedNightTimer.avgLitersPerKwh}`,
      `${result.naiveEqualEnergy.avgLitersPerKwh}`,
      `${result.maxUnconstrained.avgLitersPerKwh}`,
    ],
    [
      "NADA vs Baseline Water",
      "Optimal",
      `${result.fixedNightTimer.deltaVsFixedTimerPct >= 0 ? "+" : ""}${result.fixedNightTimer.deltaVsFixedTimerPct}%`,
      `+${result.naiveEqualEnergy.extraWaterPct}%`,
      "-",
    ],
    [
      "High-PM10 Filter Wear Hrs",
      `0h (${result.smart.dustLockoutHours} locked)`,
      `${result.fixedNightTimer.dustExposureHours} hrs`,
      `${result.naiveEqualEnergy.dustExposureHours} hrs`,
      `${result.maxUnconstrained.dustExposureHours} hrs`,
    ],
  ];

  doc.setFont("helvetica", "normal");
  compRows.forEach(([metric, sVal, tVal, nVal, mVal], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(249, 248, 245);
      doc.rect(14, y, W - 28, 6.8, "F");
    }
    doc.setTextColor(17, 24, 39);
    doc.text(metric, 17, y + 4.6);
    doc.setTextColor(15, 118, 110);
    doc.setFont("helvetica", "bold");
    doc.text(sVal, 82, y + 4.6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(3, 105, 161);
    doc.text(tVal, 109, y + 4.6);
    doc.setTextColor(75, 85, 99);
    doc.text(nVal, 141, y + 4.6);
    doc.text(mVal, 174, y + 4.6);
    y += 6.8;
  });

  if (solarSim) {
    y += 7;
    doc.setTextColor(17, 24, 39);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("3. EQUAL-CAPEX OFF-GRID SOLAR COMPARISON (48H PREVIEW + 8,760H LCOW)", 14, y);
    y += 3.5;

    doc.setFontSize(8.5);
    const eqSign = solarSim.forecastVsTimerOnBatteryPct >= 0 ? "+" : "";
    const dispatchLine =
      `48h Dispatch Preview: Equal-CAPEX 1x PV-Only (${solarSim.equalCapexPvOnlyKwp} kWp, 0 bat) = ` +
      `${solarSim.equalCapexPvOnlyLiters} L | Bat + 00-06 Timer = ${solarSim.batteryFixedTimerLiters} L | ` +
      `Bat + NADA = ${solarSim.nightShiftLiters} L (${eqSign}${solarSim.forecastVsTimerOnBatteryPct}% vs Timer).`;
    const wrappedDispatch: string[] = doc.splitTextToSize(dispatchLine, W - 36);
    const lcowLine =
      annual8760OffGridLcow !== undefined
        ? `Full-Year 8,760h Off-Grid LCOW (2025 ERA5, 1x GEN-M1): AED ${annual8760OffGridLcow.toFixed(
            2
          )}/L (excludes filters, lab tests, PV wash & dust pauses).`
        : null;
    const wrappedLcow: string[] = lcowLine ? doc.splitTextToSize(lcowLine, W - 36) : [];
    const boxH = 11 + (wrappedDispatch.length + wrappedLcow.length) * 4.6;

    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(15, 118, 110);
    doc.roundedRect(14, y, W - 28, boxH, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setTextColor(17, 24, 39);
    doc.text(
      `Identical System CAPEX: AED ${solarSim.totalCapexAed.toLocaleString()} (Solar ${pvCostAedPerKwp.toLocaleString()}/kWp, LiFePO4 ${batteryCostAedPerKwh.toLocaleString()}/kWh)`,
      18,
      y + 6.2
    );

    let textY = y + 11.4;
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 118, 110);
    doc.text(wrappedDispatch, 18, textY);
    textY += wrappedDispatch.length * 4.6;

    if (wrappedLcow.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(55, 65, 81);
      doc.text(wrappedLcow, 18, textY);
    }

    y += boxH + 6;
  } else {
    y += 8;
  }

  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(
    `${solarSim ? "4" : "3"}. RECOMMENDED CONTIGUOUS RUN WINDOWS (ASIA/DUBAI)`,
    14,
    y
  );

  y += 3.5;
  if (result.windows.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.text("No eligible operating windows under current dust/humidity thresholds.", 16, y + 6);
  } else {
    const shownWindows = result.windows.slice(0, 7);
    doc.setFillColor(248, 247, 244);
    doc.setDrawColor(229, 227, 220);
    const boxH = 6 + shownWindows.length * 6.5;
    doc.roundedRect(14, y, W - 28, boxH, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    shownWindows.forEach((w, i) => {
      const dayLabel = w.dayIndex === 0 ? "Day 1" : "Day 2";
      const startH = w.startTime.slice(11, 16);
      const endHNum = (parseInt(w.endTime.slice(11, 13), 10) + 1) % 24;
      const endH = `${String(endHNum).padStart(2, "0")}:00`;
      doc.setTextColor(17, 24, 39);
      doc.text(
        `${dayLabel}  |  ${startH} - ${endH} (${w.hoursCount}h)   ->   ${w.expectedLiters} L   |   ${w.expectedKwh} kWh   |   ${w.avgLitersPerKwh} L/kWh`,
        18,
        y + 6 + i * 6.5
      );
    });
  }

  doc.setDrawColor(229, 227, 220);
  doc.line(14, 280, W - 14, 280);
  doc.setFontSize(7.6);
  doc.setTextColor(107, 114, 128);
  doc.text(
    "Thermodynamics: ASHRAE Magnus-Tetens (+/-15% uncertainty) | Data: Open-Meteo & CAMS (CC-BY 4.0) | Automation: GET /api/schedule",
    14,
    286
  );

  doc.save(`NADA-Schedule-${buildSafeFileSlug(siteName)}.pdf`);
}
