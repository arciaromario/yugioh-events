"use client";

import { BellOff, BellRing, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { deletePushSubscription, savePushSubscription } from "@/app/actions";
import { VAPID_PUBLIC_KEY, urlBase64ToUint8Array } from "@/lib/push";
import { Notice, buttonClass } from "./ui";

type Status = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

async function registration() {
  return navigator.serviceWorker.register("/sw.js");
}

function toInput(sub: PushSubscription) {
  const json = sub.toJSON();
  return { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" };
}

/**
 * Activa o desactiva las notificaciones push en este dispositivo. En iPhone solo
 * funcionan con la app instalada en la pantalla de inicio (iOS 16.4 o posterior).
 */
export function PushToggle() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ error?: string; ok?: string }>();

  useEffect(() => {
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setStatus(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      try {
        const reg = await registration();
        const sub = await reg.pushManager.getSubscription();
        // Si ya estaba suscrito, se vuelve a guardar: en este navegador pudo entrar otra cuenta.
        if (sub && Notification.permission === "granted") {
          await savePushSubscription(toInput(sub));
          return setStatus("on");
        }
        setStatus("off");
      } catch {
        setStatus("unsupported");
      }
    })();
  }, []);

  async function enable() {
    setBusy(true);
    setState(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await registration();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
      const result = await savePushSubscription(toInput(sub));
      setState(result);
      if (!result?.error) setStatus("on");
    } catch {
      setState({ error: "Este navegador no permitió activar las notificaciones." });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setState(undefined);
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus("off");
      setState({ ok: "Notificaciones desactivadas en este dispositivo." });
    } catch {
      setState({ error: "No se pudieron desactivar las notificaciones." });
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading" || status === "unsupported") return null;

  const help: Record<Exclude<Status, "loading" | "unsupported">, string> = {
    "ios-install": "En iPhone llegan con la app instalada: en Safari, Compartir → Añadir a pantalla de inicio, y ábrela desde ahí.",
    denied: "Las bloqueaste para esta app. Actívalas en los ajustes del navegador o del móvil y vuelve a esta pantalla.",
    off: "Te avisamos en el móvil de tu emparejamiento, de los resultados que reporta tu rival y de los cambios en tus torneos.",
    on: "Las recibes en este dispositivo. En cada móvil o navegador se activan por separado.",
  };

  return (
    <section aria-labelledby="push-title" className="mb-4 rounded-xl border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-solid/10 text-brand">
          {status === "on" ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="push-title" className="font-semibold">
            {status === "on" ? "Notificaciones activadas" : "Notificaciones en el móvil"}
          </h2>
          <p className="mt-0.5 text-sm text-mute">{help[status]}</p>
        </div>
      </div>
      {(status === "off" || status === "on") && (
        <button
          type="button"
          onClick={status === "on" ? disable : enable}
          disabled={busy}
          className={`${buttonClass(status === "on" ? "secondary" : "primary")} mt-3 w-full`}
        >
          {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : status === "on" ? <BellOff aria-hidden className="size-4" /> : <BellRing aria-hidden className="size-4" />}
          {status === "on" ? "Desactivar en este dispositivo" : "Activar notificaciones"}
        </button>
      )}
      {state && <div className="mt-3"><Notice state={state} /></div>}
    </section>
  );
}
