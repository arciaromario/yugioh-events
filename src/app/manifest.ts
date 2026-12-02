import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Yugioh Events",
    short_name: "Yugioh Events",
    description: "Torneos, ranking Elo e historial entre amigos",
    start_url: "/torneos",
    display: "standalone",
    background_color: "#12102b", // el fondo del icono, para la pantalla de arranque
    theme_color: "#1d3fbf",
    lang: "es",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
