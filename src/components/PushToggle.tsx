"use client";

import { BellOff, BellRing, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  currentSubscription, disablePush, enablePush, isInstalledApp, isIos, pushSupported, saveChoice, syncSubscription,
} from "@/lib/push-client";
import { Notice, buttonClass } from "./ui";

type Status = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

const HELP: Record<Exclude<Status, "loading">, string> = {
  unsupported: "Este navegador no admite notificaciones. Usa la app Android o Chrome, Edge o Firefox.",
  "ios-install": "En iPhone llegan con la app instalada: en Safari, Compartir → Añadir a pantalla de inicio, y ábrela desde ahí.",
  denied: "Las bloqueaste para esta app. Actívalas en los ajustes del móvil o del navegador y vuelve aquí.",
  off: "Te avisamos de tus emparejamientos, de los resultados que reporta tu rival, de los cambios en tus torneos y de las versiones nuevas.",
  on: "Las recibes en este dispositivo. En cada móvil o navegador se activan por separado.",
};

/**
 * Notificaciones de este dispositivo, en Perfil → Opciones. En iPhone solo
 * funcionan con la app instalada en la pantalla de inicio (iOS 16.4 o posterior).
 */
export function PushToggle() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ error?: string; ok?: string }>();

  useEffect(() => {
    (async () => {
      if (!pushSupported()) return setStatus(isIos() && !isInstalledApp() ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      try {
        const sub = await currentSubscription();
        if (sub) {
          await syncSubscription(sub);
          return setStatus("on");
        }
        setStatus("off");
      } catch {
        setStatus("unsupported");
      }
    })();
  }, []);

  async function toggle() {
    setBusy(true);
    setState(undefined);
    try {
      if (status === "on") {
        const res = await disablePush();
        saveChoice("rechazadas");
        setStatus("off");
        setState(res?.error ? res : { ok: "Notificaciones desactivadas en este dispositivo." });
        return;
      }
      const res = await enablePush();
      if (res === "denied" || res === "default") {
        if (res === "denied") saveChoice("rechazadas");
        setStatus(res === "denied" ? "denied" : "off");
        return;
      }
      setState(res);
      if (!res?.error) {
        saveChoice("activadas");
        setStatus("on");
      }
    } catch {
      setState({ error: "Este dispositivo no permitió cambiar las notificaciones." });
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") {
    return <p className="flex min-h-11 items-center gap-2 text-sm text-mute"><Loader2 aria-hidden className="size-4 animate-spin" /> Comprobando este dispositivo…</p>;
  }

  const on = status === "on";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-solid/10 text-brand">
          {on ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{on ? "Activadas en este dispositivo" : "Desactivadas en este dispositivo"}</p>
          <p className="mt-0.5 text-sm text-mute">{HELP[status]}</p>
        </div>
      </div>
      {(status === "off" || on) && (
        <button type="button" onClick={toggle} disabled={busy} className={`${buttonClass(on ? "secondary" : "primary")} w-full sm:w-auto sm:self-start`}>
          {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : on ? <BellOff aria-hidden className="size-4" /> : <BellRing aria-hidden className="size-4" />}
          {on ? "Desactivar notificaciones" : "Activar notificaciones"}
        </button>
      )}
      <Notice state={state} />
    </div>
  );
}
