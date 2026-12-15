import type { Metadata, Viewport } from "next";

import { KeepWarm } from "@/components/KeepWarm";
import { PwaBoot } from "@/components/PwaBoot";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PolatTips — 3 saatlik kuponlar · 2.5 üst gol, 8.5 üst korner ve İY 0.5 üst gol",
    template: "%s · PolatTips",
  },
  description:
    "PolatTips: günün maçları ESPN verisiyle analiz edilir; 3 saatlik dönemler için ayrı gol ve korner kuponları. 2.5 üst gol, 8.5 üst korner ve ilk yarı 0.5 üst gol.",
  applicationName: "PolatTips",
  keywords: ["futbol tahmin", "kupon", "2.5 üst", "korner üst", "ilk yarı gol", "PolatTips"],
  openGraph: {
    title: "PolatTips",
    description: "3 saatlik dönem kuponları: ayrı gol (2.5 üst) ve korner (8.5 üst) kuponları.",
    type: "website",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "PolatTips", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#12100f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const BOOT_SCRIPT = `
try{
  var t = localStorage.getItem("polattips-theme");
  if (t === null) { t = localStorage.getItem("golradar-theme"); if (t !== null) localStorage.setItem("polattips-theme", t); }
  var theme = t === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#fbf6ea" : "#12100f");
  // Takip listesi kaldırıldı: eski cihazlarda kalan kayıtlar silinir
  Object.keys(localStorage).forEach(function (k) {
    if (k.indexOf("golradar-follow") === 0 || k.indexOf("polattips-follow") === 0) localStorage.removeItem(k);
  });
}catch(e){}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        {children}
        <KeepWarm />
        <PwaBoot />
      </body>
    </html>
  );
}
