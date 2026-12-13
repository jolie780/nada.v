import jsPDF from "jspdf";
import type { AwgModelSpec } from "./awgModels";
import type { SchedulerResult } from "./scheduler";

export function downloadScheduleCsv(
  siteName: string,
  modelName: string,
  result: SchedulerResult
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
  a.download = `NADA-Schedule-${siteName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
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
  dataSourceLabel: string
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = 210;

  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, W, 32, "F");
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 32, W, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("NADA — ATMOSPHERIC WATER RUN SCHEDULE & AUDIT", 14, 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(209, 213, 219);
  doc.text(
    `Al Dhafra Region, UAE  |  Track 1: Environment (Ma Hawa Award)  |  Generated: ${new Date()
      .toISOString()
      .slice(0, 16)}Z`,
    14,
    22
  );

  let y = 42;
  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. SITE, UNIT & MODEL UNCERTAINTY DISCLOSURE", 14, y);

  y += 4;
  doc.setDrawColor(229, 227, 220);
  doc.setFillColor(248, 247, 244);
  doc.roundedRect(14, y, W - 28, 25, 1.5, 1.5, "FD");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(`Site: ${siteName}  (${lat.toFixed(4)} N, ${lon.toFixed(4)} E, ${elevationM} m ASL)`, 18, y + 7);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Unit: ${model.name} (${model.ratedLitersPerDay} L/day rated; smooth ramp >= ${model.minTempC}C, >= ${model.minRhPct}% RH; +/-15% uncertainty)`,
    18,
    y + 13.5
  );
  doc.text(`Data Basis: ${dataSourceLabel}`, 18, y + 20);

  y += 33;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("2. APPLES-TO-APPLES EQUAL-ENERGY AUDIT (IDENTICAL kWh BUDGET)", 14, y);

  y += 4;
  doc.setFillColor(17, 24, 39);
  doc.rect(14, y, W - 28, 7, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.2);
  doc.text("METRIC (48 HOURS)", 17, y + 4.8);
  doc.text("NADA OPTIMAL", 92, y + 4.8);
  doc.text("NAIVE EQUAL-ENERGY", 136, y + 4.8);
  doc.text("MAX 24/7 REF", 174, y + 4.8);

  y += 7;
  const compRows: Array<[string, string, string, string]> = [
    [
      "Water Harvested (L)",
      `${result.smart.totalLiters} L`,
      `${result.naiveEqualEnergy.totalLiters} L`,
      `${result.maxUnconstrained.totalLiters} L`,
    ],
    [
      "Electricity Consumed",
      `${result.smart.totalKwh} kWh`,
      `${result.naiveEqualEnergy.totalKwh} kWh`,
      `${result.maxUnconstrained.totalKwh} kWh`,
    ],
    [
      "Yield Efficiency (L/kWh)",
      `${result.smart.avgLitersPerKwh}`,
      `${result.naiveEqualEnergy.avgLitersPerKwh}`,
      `${result.maxUnconstrained.avgLitersPerKwh}`,
    ],
    [
      "Equal-Energy Water Gain",
      `+${result.naiveEqualEnergy.extraWaterPct}% (+${result.naiveEqualEnergy.extraLitersWithNada} L)`,
      "Baseline",
      "—",
    ],
    [
      "High-PM10 Filter Wear Hrs",
      `0 hrs (${result.smart.dustLockoutHours} locked)`,
      `${result.naiveEqualEnergy.dustExposureHours} hrs`,
      `${result.maxUnconstrained.dustExposureHours} hrs`,
    ],
  ];

  doc.setFont("helvetica", "normal");
  compRows.forEach(([metric, sVal, nVal, mVal], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(249, 248, 245);
      doc.rect(14, y, W - 28, 7, "F");
    }
    doc.setTextColor(17, 24, 39);
    doc.text(metric, 17, y + 4.8);
    doc.setTextColor(15, 118, 110);
    doc.setFont("helvetica", "bold");
    doc.text(sVal, 92, y + 4.8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(75, 85, 99);
    doc.text(nVal, 136, y + 4.8);
    doc.text(mVal, 174, y + 4.8);
    y += 7;
  });

  y += 9;
  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("3. RECOMMENDED CONTIGUOUS RUN WINDOWS (ASIA/DUBAI)", 14, y);

  y += 4;
  if (result.windows.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No eligible operating windows under current dust/humidity thresholds.", 16, y + 6);
  } else {
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(15, 118, 110);
    const boxH = Math.min(80, 8 + result.windows.length * 7);
    doc.roundedRect(14, y, W - 28, boxH, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    result.windows.slice(0, 9).forEach((w, i) => {
      const dayLabel = w.dayIndex === 0 ? "Day 1" : "Day 2";
      const startH = w.startTime.slice(11, 16);
      const endHNum = (parseInt(w.endTime.slice(11, 13), 10) + 1) % 24;
      const endH = `${String(endHNum).padStart(2, "0")}:00`;
      doc.setTextColor(17, 24, 39);
      doc.text(
        `${dayLabel}  |  ${startH} - ${endH} (${w.hoursCount}h)   ->   ${w.expectedLiters} L   |   ${w.expectedKwh} kWh   |   ${w.avgLitersPerKwh} L/kWh`,
        18,
        y + 7 + i * 7
      );
    });
  }

  doc.setDrawColor(229, 227, 220);
  doc.line(14, 280, W - 14, 280);
  doc.setFontSize(7.8);
  doc.setTextColor(107, 114, 128);
  doc.text(
    "Thermodynamics: ASHRAE Magnus-Tetens (+/-15% uncertainty) | Data: Open-Meteo & CAMS (CC-BY 4.0) | Automation: GET /api/schedule",
    14,
    286
  );

  doc.save(`NADA-Schedule-${siteName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`);
}
