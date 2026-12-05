import { applyOfflineOps, OfflineOpError, type OfflineOp, type OfflineOpBody } from "@/lib/domain/offlineTournament";
import type { TournamentRaw } from "@/lib/tournament";
import { deleteOffline, getOffline, putOffline, type OfflineTournament } from "./store";

/** Pantalla desde la que se gestiona un torneo sin conexión. */
export const offlineHref = (id: string) => `/sin-conexion?t=${encodeURIComponent(id)}`;

export class NoConnectionError extends Error {
  constructor() { super("Sin conexión. Se sincronizará cuando vuelva."); }
}

type ApiResult = { raw?: TournamentRaw; userId?: string; applied?: string[]; failedId?: string; error?: string; ok?: boolean };

async function api(body: Record<string, unknown>): Promise<ApiResult> {
  let res: Response;
  try {
    res = await fetch("/api/offline", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new NoConnectionError();
  }
  // Sin sesión, el middleware redirige a /login y llega HTML.
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
    return { error: "Sesión caducada. Vuelve a entrar con conexión; lo que hiciste sigue guardado en el teléfono." };
  }
  return (await res.json()) as ApiResult;
}

/** Lo que ve el organizador: los datos del servidor más lo hecho en el teléfono. */
export function localState(t: OfflineTournament): TournamentRaw {
  return applyOfflineOps(t.base, [...t.applied, ...t.queue]);
}

/** Pide al service worker que guarde la pantalla sin conexión para abrirla sin red. */
export async function cacheOfflineScreen() {
  try {
    const reg = await navigator.serviceWorker?.register("/sw.js");
    const sw = reg?.active ?? reg?.installing ?? reg?.waiting;
    sw?.postMessage({ type: "precache-offline" });
  } catch {
    // Sin service worker (navegador antiguo o modo privado): funcionará mientras no se cierre la pestaña.
  }
}

/** Bloquea el torneo para este teléfono y guarda sus datos (RF-166). */
export async function prepareOffline(id: string): Promise<OfflineTournament> {
  const res = await api({ action: "take", tournamentId: id });
  if (res.error || !res.raw || !res.userId) throw new Error(res.error ?? "No se pudo preparar el torneo.");
  const existing = await getOffline(id);
  // Si ya estaba preparado en este teléfono con cambios sin enviar, se conservan.
  const t: OfflineTournament = existing && existing.queue.length
    ? { ...existing, userId: res.userId }
    : { id, userId: res.userId, base: res.raw, applied: [], queue: [], preparedAt: new Date().toISOString(), syncedAt: new Date().toISOString(), lastError: null };
  await putOffline(t);
  await cacheOfflineScreen();
  return t;
}

/** Añade una acción a la cola tras comprobar que es válida sobre los datos locales (RF-167). */
export async function enqueue(t: OfflineTournament, body: OfflineOpBody): Promise<OfflineTournament> {
  applyOfflineOps(localState(t), [body]); // lanza OfflineOpError si no vale
  const op = { ...body, id: crypto.randomUUID(), at: new Date().toISOString() } as OfflineOp;
  return putOffline({ ...t, queue: [...t.queue, op] });
}

let running: Promise<OfflineTournament> | null = null;

/**
 * Envía la cola en orden (RF-168). Lo aceptado pasa a `applied`; si todo entró, recarga
 * los datos del servidor como nueva base. Se detiene en la primera operación rechazada.
 */
export function syncOffline(id: string): Promise<OfflineTournament> {
  if (running) return running;
  running = (async () => {
    let t = await getOffline(id);
    if (!t) throw new Error("Este torneo ya no está preparado en el teléfono.");
    if (t.queue.length) {
      const res = await api({ action: "apply", tournamentId: id, ops: t.queue });
      const done = new Set(res.applied ?? []);
      t = {
        ...t,
        applied: [...t.applied, ...t.queue.filter((o) => done.has(o.id))],
        queue: t.queue.filter((o) => !done.has(o.id)),
        lastError: res.error ? { opId: res.failedId ?? "", message: res.error } : null,
      };
      await putOffline(t);
      if (res.error) return t;
    }
    const snap = await api({ action: "snapshot", tournamentId: id });
    if (snap.raw) {
      t = { ...t, base: snap.raw, applied: [], lastError: null, syncedAt: new Date().toISOString() };
      await putOffline(t);
    } else if (snap.error) {
      t = { ...t, lastError: { opId: "", message: snap.error } };
      await putOffline(t);
    }
    return t;
  })().finally(() => { running = null; });
  return running;
}

/** Sincroniza todo y devuelve el torneo a la gestión normal (RF-169). */
export async function finishOffline(id: string): Promise<void> {
  const t = await syncOffline(id);
  if (t.queue.length) throw new Error(t.lastError?.message ?? "Quedan cambios sin sincronizar.");
  const res = await api({ action: "release", tournamentId: id });
  if (res.error) throw new Error(res.error);
  await deleteOffline(id);
}

/** Descarta las acciones que el servidor no aceptó (y las posteriores) y recarga sus datos. */
export async function discardPending(id: string): Promise<OfflineTournament> {
  const t = await getOffline(id);
  if (!t) throw new Error("Este torneo ya no está preparado en el teléfono.");
  await putOffline({ ...t, queue: [], lastError: null });
  return syncOffline(id);
}

export { OfflineOpError };
