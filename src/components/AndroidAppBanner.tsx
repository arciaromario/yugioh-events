"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "./ui";

/**
 * Aviso para descargar el APK (/android) que solo ven los móviles Android desde el
 * navegador. Al cerrarlo, o al tocar Descargar, se guarda en localStorage y no vuelve
 * a salir salvo que se borren los datos del sitio.
 */
const CLOSED_KEY = "yge:aviso-android-cerrado";

/** Dentro de la app Android (TWA) la primera carga llega con este referrer. */
const APP_REFERRER = "android-app://com.yugiohevents.app";

function shouldShow(): boolean {
  try {
    if (localStorage.getItem(CLOSED_KEY)) return false;
    if (!/Android/i.test(navigator.userAgent)) return false;
    // Ya está en la app: la TWA comparte el almacenamiento con Chrome, así que se marca
    // como cerrado y tampoco sale después en el navegador.
    if (document.referrer.startsWith(APP_REFERRER)) {
      localStorage.setItem(CLOSED_KEY, "app");
      return false;
    }
    // App instalada (TWA o PWA) abierta sin barra del navegador.
    if (matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) return false;
    return true;
  } catch {
    // Sin acceso a localStorage (modo privado estricto) no se puede recordar el cierre.
    return false;
  }
}

export function AndroidAppBanner({ className = "" }: { className?: string }) {
  const [visible, setVisible] = useState(false);

  // Solo en el cliente: el servidor no sabe qué dispositivo es ni qué hay guardado.
  useEffect(() => {
    if (shouldShow()) setVisible(true);
  }, []);

  if (!visible) return null;

  const close = (reason: "cerrado" | "descargado") => {
    try {
      localStorage.setItem(CLOSED_KEY, reason);
    } catch {
      // Si no se puede guardar, al menos desaparece en esta visita.
    }
    setVisible(false);
  };

  return (
    <aside
      aria-label="App para Android"
      className={`flex items-center gap-3 rounded-xl border border-line bg-card py-2 pr-1 pl-3 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- icono estático de 40 px */}
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl" />
      <p className="min-w-0 flex-1 text-sm leading-snug font-semibold">App para Android</p>
      <a href="/android" onClick={() => close("descargado")} className={`${buttonClass()} shrink-0 px-3 text-sm`}>
        <Download aria-hidden className="size-4" /> Descargar
      </a>
      <button
        type="button"
        onClick={() => close("cerrado")}
        aria-label="Cerrar el aviso de la app para Android"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-bg hover:text-ink"
      >
        <X aria-hidden className="size-5" />
      </button>
    </aside>
  );
}
