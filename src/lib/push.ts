/**
 * Clave pública VAPID de las notificaciones push. Es pública por diseño (el navegador
 * la necesita para suscribirse); la privada solo está en Vercel (VAPID_PRIVATE_KEY).
 */
export const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??
  "BEfRAoSYzVQIV54YI6FCVACeRoaYqXzlsfu65f2wLutB7PbfZPYGajK-BZInX61yS9Q2kSJ_SwVu8Ovr3hPyIPg";

/** Convierte la clave base64url al formato que pide PushManager.subscribe. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
