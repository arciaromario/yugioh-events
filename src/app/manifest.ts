import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Yu-Gi-Oh Events",
    short_name: "YGO Events",
    description: "Torneos, ranking Elo e historial entre amigos",
    start_url: "/torneos",
    display: "standalone",
    background_color: "#0e0f16",
    theme_color: "#1d3fbf",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
