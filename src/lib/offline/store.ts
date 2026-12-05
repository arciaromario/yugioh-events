import type { OfflineOp } from "@/lib/domain/offlineTournament";
import type { TournamentRaw } from "@/lib/tournament";

/**
 * Torneos preparados para gestionarse sin conexión (RF-166), guardados en IndexedDB.
 *
 * El estado que ve el organizador es `base` (los datos del servidor al prepararlo o tras
 * la última sincronización completa) más `applied` (operaciones que el servidor ya aceptó
 * pero que `base` aún no incluye) más `queue` (las que faltan por enviar).
 */
export interface OfflineTournament {
  id: string;
  userId: string;
  base: TournamentRaw;
  applied: OfflineOp[];
  queue: OfflineOp[];
  preparedAt: string;
  syncedAt: string | null;
  /** Error de la última sincronización: la operación que el servidor rechazó. */
  lastError: { opId: string; message: string } | null;
}

const DB = "yge-sin-conexion";
const STORE = "torneos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("No se pudo abrir el almacenamiento del teléfono."));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? new Error("No se pudo guardar en el teléfono."));
      tx.onabort = () => reject(tx.error ?? new Error("No se pudo guardar en el teléfono."));
    });
  } finally {
    db.close();
  }
}

export const listOffline = () => run<OfflineTournament[]>("readonly", (s) => s.getAll());
export const getOffline = (id: string) => run<OfflineTournament | undefined>("readonly", (s) => s.get(id));
export const putOffline = (t: OfflineTournament) => run("readwrite", (s) => s.put(t)).then(() => t);
export const deleteOffline = (id: string) => run("readwrite", (s) => s.delete(id)).then(() => undefined);
