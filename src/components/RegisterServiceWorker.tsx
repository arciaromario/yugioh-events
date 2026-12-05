"use client";

import { useEffect } from "react";

/**
 * Registra el service worker en cada visita: además de las notificaciones, guarda la
 * pantalla sin conexión (RF-166) para que la app abra aunque no haya red.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
