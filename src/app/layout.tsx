import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NADA (ندى) — Al Dhafra Atmospheric Water Forecaster & Smart Scheduler",
  description:
    "Real-data 48-hour atmospheric water yield forecaster, dust-safe AWG scheduler, and 2025 ERA5 Al Dhafra suitability atlas — Tatweer Hackathon 2026 Track 1.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#F8F7F4] text-[#111827] antialiased">{children}</body>
    </html>
  );
}
