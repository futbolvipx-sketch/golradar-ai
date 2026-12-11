import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "GOL RADAR AI — Günün tüm maçları, gerçek zamanlı analiz",
    template: "%s · GOL RADAR AI",
  },
  description:
    "Günün tüm futbol maçlarını ESPN canlı akışından çekip Poisson + Dixon-Coles modeliyle analiz eden radar: canlı sinyaller, xG, 1X2, korner ve güven skoru.",
  applicationName: "GOL RADAR AI",
  keywords: ["futbol tahmin", "canlı sinyal", "xG", "Poisson modeli", "korner", "GOL RADAR AI"],
  openGraph: {
    title: "GOL RADAR AI",
    description: "Günün tüm maçları, gerçek istatistiklerle canlı analiz.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#040806",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("golradar-theme");if(t==="light"){document.documentElement.dataset.theme="light"}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
