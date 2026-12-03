"use client";

import { BellRing, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  currentSubscription, enablePush, isInstalledApp, pushSupported, readChoice, saveChoice, syncSubscription,
} from "@/lib/push-client";
import { Notice, buttonClass } from "./ui";
import { ABOVE_BOTTOM_NAV } from "./nav";

/**
 * La primera vez que se abre la app instalada (PWA o APK de Android) pregunta si
 * quieres notificaciones. El permiso del sistema se pide desde el botón, porque
 * iPhone solo lo permite tras un toque. La decisión se guarda en localStorage y no
 * se vuelve a preguntar; después se cambia en Perfil → Opciones.
 */
export function NotificationPrompt() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ error?: string }>();
  const activate = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (async () => {
      if (!pushSupported() || !isInstalledApp() || readChoice()) return;
      if (Notification.permission === "denied") return saveChoice("rechazadas");
      try {
        // Permiso ya concedido (p. ej. desde los ajustes del móvil): se suscribe sin preguntar.
        const sub = Notification.permission === "granted" ? await currentSubscription() : null;
        if (sub) {
          await syncSubscription(sub);
          return saveChoice("activadas");
        }
      } catch {
        // Si falla la comprobación, se pregunta igual.
      }
      setOpen(true);
    })();
  }, []);

  useEffect(() => {
    if (open) activate.current?.focus();
  }, [open]);

  if (!open) return null;

  const later = () => {
    saveChoice("ahora-no");
    setOpen(false);
  };

  async function enable() {
    setBusy(true);
    setState(undefined);
    try {
      const res = await enablePush();
      if (res === "denied" || res === "default") {
        saveChoice(res === "denied" ? "rechazadas" : "ahora-no");
        setOpen(false);
        return;
      }
      if (res?.error) return setState(res);
      saveChoice("activadas");
      setOpen(false);
    } catch {
      setState({ error: "No se pudieron activar. Puedes intentarlo después en Perfil → Opciones." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 z-40" style={{ bottom: ABOVE_BOTTOM_NAV }}>
      <div className="mx-auto max-w-xl px-4">
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="push-prompt-title"
          aria-describedby="push-prompt-text"
          onKeyDown={(e) => e.key === "Escape" && !busy && later()}
          className="pointer-events-auto rounded-2xl border border-line bg-bg p-4 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)]"
        >
          <div className="flex items-start gap-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-solid/10 text-brand">
              <BellRing className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="push-prompt-title" className="font-display text-lg font-bold leading-tight">¿Te avisamos en el móvil?</h2>
              <p id="push-prompt-text" className="mt-1 text-sm text-mute">
                Cuando te emparejen, cuando tu rival reporte el resultado y cuando haya una versión nueva. Lo puedes cambiar en Perfil → Opciones.
              </p>
            </div>
          </div>
          {state && <div className="mt-3"><Notice state={state} /></div>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={later} disabled={busy} className={buttonClass("secondary")}>Ahora no</button>
            <button ref={activate} type="button" onClick={enable} disabled={busy} className={buttonClass()}>
              {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <BellRing aria-hidden className="size-4" />} Activar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
