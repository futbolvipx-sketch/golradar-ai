import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "GOL RADAR AI — Futbol maç tahmin motoru",
    template: "%s · GOL RADAR AI",
  },
  description:
    "Poisson ve Dixon-Coles tabanlı futbol maç tahmin motoru: xG, 1X2 olasılıkları, 2.5 üst/alt, karşılıklı gol ve güven skoru.",
  applicationName: "GOL RADAR AI",
  keywords: [
    "futbol tahmin",
    "xG",
    "Poisson modeli",
    "Süper Lig",
    "maç olasılık",
    "GOL RADAR AI",
  ],
  openGraph: {
    title: "GOL RADAR AI",
    description: "Sahadaki olasılıkları radara al.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#05070d",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>
        <div className="bg-grid" aria-hidden="true" />
        <div className="bg-glow" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
