import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NADA (ندى) — Al Dhafra AWG Siting Atlas, Off-Grid Solar Sizer & Economics",
  description:
    "2025 ERA5 Al Dhafra atmospheric water siting atlas, equal-CAPEX solar+battery sizing, full-year LCOW economics, and dust-safe automation.",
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
