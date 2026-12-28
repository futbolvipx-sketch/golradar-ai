import type { Metadata, Viewport } from "next";

import { KeepWarm } from "@/components/KeepWarm";
import { PwaBoot } from "@/components/PwaBoot";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Tahminx — futbol maç tahminleri ve kuponlar",
    template: "%s · Tahminx",
  },
  description:
    "Tahminx: 7.5 üst maç korneri, İY 3.5 üst korner ve karışık futbol tahminleri.",
  applicationName: "Tahminx",
  keywords: ["futbol tahmin", "kupon", "7.5 üst korner", "ilk yarı korner", "Tahminx"],
  openGraph: {
    title: "Tahminx",
    description: "Günün korner ve karışık maç tahminleri; yüzdeler model olasılığıdır.",
    type: "website",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "Tahminx", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f1f7f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const BOOT_SCRIPT = `
try {
  var saved = localStorage.getItem("tahminx-theme");
  var theme = saved === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#12100f" : "#f1f7f2");
  Object.keys(localStorage).forEach(function (k) {
    if (k.indexOf("golradar-follow") === 0 || k.indexOf("polattips-follow") === 0) localStorage.removeItem(k);
  });
} catch (e) {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" data-theme="light" suppressHydrationWarning>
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
