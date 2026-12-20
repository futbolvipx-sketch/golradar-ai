import type { MetadataRoute } from "next";

/** PWA manifesti — /manifest.webmanifest olarak sunulur */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PolatTips — günün kuponları",
    short_name: "PolatTips",
    description:
      "Her biri dört farklı maçlık 2.5 üst gol, 7.5 üst korner, İY 0.5 üst ve karışık kuponlar. Aynı maç kuponlar arasında tekrarlanmaz; sonuçlar gerçek maç verisiyle izlenir.",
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
