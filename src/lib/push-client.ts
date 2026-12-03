"use client";

import { deletePushSubscription, savePushSubscription, type ActionState } from "@/app/actions";
import { VAPID_PUBLIC_KEY, urlBase64ToUint8Array } from "@/lib/push";

/**
 * Notificaciones push en el navegador: lo comparten el aviso del primer arranque
 * (NotificationPrompt) y Opciones (PushToggle).
 */

/** Decisión guardada en este dispositivo: activadas, rechazadas o «ahora no». */
export const PUSH_CHOICE_KEY = "yge:notificaciones";
export type PushChoice = "activadas" | "rechazadas" | "ahora-no";

export function readChoice(): PushChoice | null {
  try {
    return localStorage.getItem(PUSH_CHOICE_KEY) as PushChoice | null;
  } catch {
    return null;
  }
}

export function saveChoice(choice: PushChoice) {
  try {
    localStorage.setItem(PUSH_CHOICE_KEY, choice);
  } catch {
    // Sin almacenamiento (modo privado estricto): se volverá a preguntar.
  }
}

export const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Abierta como app: PWA instalada o la app Android (TWA). */
export function isInstalledApp(): boolean {
  if (matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) return true;
  if ((navigator as { standalone?: boolean }).standalone === true) return true;
  // La app Android marca este valor al abrirse (ver AndroidAppBanner).
  try {
    if (document.referrer.startsWith("android-app://com.yugiohevents.app")) return true;
  } catch {
    // Sin referrer accesible: no es la app.
  }
  return false;
}

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const registration = () => navigator.serviceWorker.register("/sw.js");

function toInput(sub: PushSubscription) {
  const json = sub.toJSON();
  return { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" };
}

/** Suscripción actual de este dispositivo, si la hay y el permiso sigue concedido. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  const reg = await registration();
  return reg.pushManager.getSubscription();
}

/** Vuelve a guardar la suscripción en el servidor (en este navegador pudo entrar otra cuenta). */
export async function syncSubscription(sub: PushSubscription) {
  return savePushSubscription(toInput(sub));
}

/**
 * Pide el permiso (debe llamarse desde un toque: iPhone lo exige), suscribe el
 * dispositivo y lo guarda. Devuelve "denied" si el jugador lo rechaza.
 */
export async function enablePush(): Promise<ActionState | "denied" | "default"> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission;
  const reg = await registration();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
  return savePushSubscription(toInput(sub));
}

export async function disablePush(): Promise<ActionState> {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    const res = await deletePushSubscription(sub.endpoint);
    await sub.unsubscribe();
    return res;
  }
  return { ok: "Notificaciones desactivadas." };
}
