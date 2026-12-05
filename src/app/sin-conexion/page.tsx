import type { Metadata } from "next";
import { OfflineApp } from "./OfflineApp";

export const metadata: Metadata = { title: "Sin conexión · Yugioh Events" };

/**
 * Gestión de torneos sin conexión (RF-166 a RF-169). Va fuera del grupo (app) porque no
 * puede depender de datos del servidor: el service worker la guarda y la sirve sin red, y
 * todo lo que muestra sale del teléfono (IndexedDB).
 */
export default function OfflinePage() {
  return <OfflineApp />;
}
