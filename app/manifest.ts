import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "FamilyOS",
    short_name: "FamilyOS",
    description: "Familienalltag an einem Ort: Kalender, Aufgaben, Geld und Regeln.",
    lang: "de",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Nur Bereiche, die alle Rollen öffnen dürfen.
    shortcuts: [
      { name: "Einkaufsliste", url: "/app/shopping", icons: [{ src: "/icons/shopping-96.png", sizes: "96x96", type: "image/png" }] },
      { name: "Kalender", url: "/app/calendar", icons: [{ src: "/icons/calendar-96.png", sizes: "96x96", type: "image/png" }] },
    ],
  };
}
