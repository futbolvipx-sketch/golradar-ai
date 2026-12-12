import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "GOL RADAR AI — Maç önü gol (1.5/2.5 üst) ve korner üstü analizi",
    template: "%s · GOL RADAR AI",
  },
  description:
    "Günün maç önü fikstürü ESPN verisiyle analiz edilir: en güvenilir 1.5 / 2.5 gol üstü ve korner üstü önerileri, gerekçeleriyle birlikte.",
  applicationName: "GOL RADAR AI",
  keywords: ["futbol tahmin", "maç önü analiz", "gol üstü", "korner", "xG", "GOL RADAR AI"],
  openGraph: {
    title: "GOL RADAR AI",
    description: "Günün maç önü fikstürü: en güvenilir 1.5/2.5 gol üstü ve korner üstü önerileri.",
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
