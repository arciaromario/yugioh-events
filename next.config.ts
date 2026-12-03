import type { NextConfig } from "next";

// Dirección pública del APK de Android, que sube el workflow .github/workflows/android.yml.
const APK_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/apps/yugioh-events.apk`;

const nextConfig: NextConfig = {
  // web-push es CommonJS: empaquetado, su export por defecto llega vacío en la ruta /api/push.
  serverExternalPackages: ["web-push"],
  async redirects() {
    // /android descarga el APK sin pedir sesión: las redirecciones van antes que el middleware.
    return [
      { source: "/android", destination: APK_URL, permanent: false },
      // Direcciones de antes de separar la gestión (RF-63, RF-66).
      { source: "/admin/nuevo", destination: "/organizar/nuevo", permanent: true },
      { source: "/torneos/:id/editar", destination: "/organizar/torneos/:id?tab=ajustes", permanent: true },
    ];
  },
  async headers() {
    // Chrome valida la app Android con este archivo; debe llegar como JSON.
    return [
      {
        source: "/.well-known/assetlinks.json",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
      {
        // Service worker de las notificaciones push: siempre la última versión.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
