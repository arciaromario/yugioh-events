"use client";

import { RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { isInstalledApp } from "@/lib/push-client";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { buttonClass } from "./ui";

/**
 * Dentro de la app Android avisa cuando hay un APK más nuevo que el instalado.
 *
 * El APK abre la web con `?apk=<versionCode>` (android/app/build.gradle) y aquí se
 * guarda en localStorage; el workflow android.yml publica la última versión en
 * `apps/version.json`. «Actualizar» descarga el APK y Android lo instala encima, sin
 * perder la sesión. Si se cierra el aviso, no vuelve hasta la siguiente versión.
 */
const INSTALLED_KEY = "yge:apk-version";
const DISMISSED_KEY = "yge:apk-aviso-cerrado";
const APP_REFERRER = "android-app://com.yugiohevents.app";
const VERSION_URL = `${SUPABASE_URL}/storage/v1/object/public/apps/version.json`;

function store(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Versión del APK instalado, o null si no se abrió nunca desde la app Android. */
function installedVersion(): number | null {
  const fromUrl = new URLSearchParams(location.search).get("apk");
  if (fromUrl && /^\d+$/.test(fromUrl)) return Number(store(INSTALLED_KEY, fromUrl));
  // Los APK anteriores a este aviso no mandan su versión: se marcan como 0 (antiguos).
  if (document.referrer.startsWith(APP_REFERRER) && !store(INSTALLED_KEY)) store(INSTALLED_KEY, "0");
  const saved = store(INSTALLED_KEY);
  return saved === null ? null : Number(saved);
}

export function AndroidUpdateBanner({ className = "" }: { className?: string }) {
  const [latest, setLatest] = useState<{ code: number; name: string } | null>(null);

  useEffect(() => {
    const installed = installedVersion();
    // Solo dentro de la app (en Chrome se comparte el almacenamiento, pero ahí no aplica).
    if (installed === null || !/Android/i.test(navigator.userAgent) || !isInstalledApp()) return;
    fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { versionCode?: number; versionName?: string } | null) => {
        const code = Number(v?.versionCode);
        if (!code || code <= installed) return;
        if (Number(store(DISMISSED_KEY)) >= code) return;
        setLatest({ code, name: v?.versionName ?? String(code) });
      })
      .catch(() => {
        // Sin conexión o sin version.json: no se avisa.
      });
  }, []);

  if (!latest) return null;

  const close = () => {
    store(DISMISSED_KEY, String(latest.code));
    setLatest(null);
  };

  return (
    <aside
      aria-label="Actualización de la app Android"
      className={`flex items-center gap-3 rounded-xl border border-line bg-card py-2 pr-1 pl-3 ${className}`}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-solid/10 text-brand">
        <RefreshCw className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <span className="block font-semibold">Nueva versión</span>
        <span className="text-mute">Sin perder nada</span>
      </p>
      <a href="/android" className={`${buttonClass()} shrink-0 px-3 text-sm`}>Actualizar</a>
      <button
        type="button"
        onClick={close}
        aria-label={`Ocultar el aviso de la versión ${latest.name}`}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-bg hover:text-ink"
      >
        <X aria-hidden className="size-5" />
      </button>
    </aside>
  );
}
