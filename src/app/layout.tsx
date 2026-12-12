import type { Metadata, Viewport } from "next";

import { KeepWarm } from "@/components/KeepWarm";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PolatTips — Maç önü gol (1.5/2.5 üst) ve korner üstü analizi",
    template: "%s · PolatTips",
  },
  description:
    "PolatTips: günün maç önü fikstürü ESPN verisiyle analiz edilir. En güvenilir 1.5 üst, 2.5 üst ve korner üst önerileri, gerekçeleri ve yüzdeleriyle birlikte.",
  applicationName: "PolatTips",
  keywords: ["futbol tahmin", "maç önü analiz", "gol üstü", "korner", "xG", "PolatTips"],
  openGraph: {
    title: "PolatTips",
    description: "Günün maç önü fikstürü: en güvenilir 1.5 üst, 2.5 üst ve korner üst önerileri.",
    type: "website",
  },
  icons: { icon: "/icon.svg" },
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
      </body>
    </html>
  );
}
