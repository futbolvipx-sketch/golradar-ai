import type { MetadataRoute } from "next";

/** PWA manifesti — /manifest.webmanifest olarak sunulur */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tahminx — günün kuponları",
    short_name: "Tahminx",
    description:
      "Korner ve karışık futbol tahminleri; yüzdeler model olasılığıdır, kesinlik garantisi değildir.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#050807",
    theme_color: "#050807",
    lang: "tr",
    dir: "ltr",
    categories: ["sports", "news"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
