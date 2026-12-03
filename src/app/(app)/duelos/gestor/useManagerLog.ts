"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { ManagerEvent, Side, StampedEvent } from "@/lib/domain/duelManager";
import { createClient } from "@/lib/supabase/client";

/** Lo que se guarda en el navegador con un solo móvil (RF-108: se recupera al volver). */
export interface LocalSave { startLp: number; bestOf: 1 | 3; events: StampedEvent[] }

export const storageKey = (matchId: string | null) => `gestor-duelo:${matchId ?? "libre"}`;

export function readLocal(matchId: string | null): LocalSave | null {
  try {
    const raw = localStorage.getItem(storageKey(matchId));
    return raw ? (JSON.parse(raw) as LocalSave) : null;
  } catch {
    return null;
  }
}

export function clearLocal(matchId: string | null) {
  try { localStorage.removeItem(storageKey(matchId)); } catch { /* sin almacenamiento: nada que borrar */ }
}

/** Un solo móvil: los eventos viven en el navegador y funcionan sin conexión. */
export function useLocalLog(matchId: string | null, save: LocalSave | null) {
  const [events, setEvents] = useState<StampedEvent[]>(save?.events ?? []);

  useEffect(() => {
    if (!save) return;
    try {
      localStorage.setItem(storageKey(matchId), JSON.stringify({ ...save, events }));
    } catch { /* almacenamiento lleno o privado: la partida sigue en memoria */ }
  }, [events, matchId, save]);

  const push = useCallback((e: ManagerEvent) => {
    setEvents((list) => [...list, { id: (list.at(-1)?.id ?? 0) + 1, at: Date.now(), by: null, e }]);
  }, []);

  return { events, push, syncing: false, offline: false };
}

type Row = { id: number; author_id: string; kind: string; payload: Record<string, unknown>; created_at: string };

/** Fila de duel_events → evento del gestor. El ganador de una partida viaja como id del jugador. */
function fromRow(r: Row, players: [string, string]): StampedEvent {
  const p = r.payload;
  const e = (r.kind === "game_confirm"
    ? { k: "game_confirm", game: Number(p.game), winner: p.winner === players[0] ? 0 : 1 }
    : { ...p, k: r.kind }) as ManagerEvent;
  return { id: r.id, at: Date.parse(r.created_at), by: r.author_id === players[0] ? 0 : 1, e };
}

function toPayload(e: ManagerEvent, players: [string, string]): Record<string, unknown> {
  const { k: _k, ...rest } = e;
  void _k;
  return e.k === "game_confirm" ? { game: e.game, winner: players[e.winner] } : rest;
}

/**
 * Dos móviles: los eventos se guardan en Postgres y llegan al otro móvil por Realtime.
 * Se aplican al momento en este móvil y se reintentan si se corta la conexión.
 */
export function useRemoteLog(matchId: string, players: [string, string], me: Side, initial: Row[], onClosed: () => void) {
  const [rows, setRows] = useState<Row[]>(initial);
  const [offline, setOffline] = useState(false);
  const sending = useRef(false);
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;

  const add = useCallback((r: Row) => {
    setRows((list) => (list.some((x) => x.id === r.id) ? list : [...list, r].sort((a, b) => a.id - b.id)));
  }, []);

  // Realtime: eventos del otro móvil y cierre del gestor.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;
    const reload = async () => {
      const { data } = await supabase.from("duel_events").select("id, author_id, kind, payload, created_at")
        .eq("match_id", matchId).order("id");
      if (!cancelled && data) setRows(data as Row[]);
    };
    void supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase.channel(`gestor-${matchId}-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "duel_events", filter: `match_id=eq.${matchId}` },
          (msg) => add(msg.new as Row))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "duel_sessions" },
          (msg) => { if ((msg.old as { match_id?: string }).match_id === matchId) closedRef.current(); })
        .subscribe((status) => { if (status === "SUBSCRIBED") void reload(); });
    });
    // Al volver a la app (pantalla apagada, otra app) se recarga por si se perdió algo.
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [add, matchId]);

  // Cola de envío: se aplica al momento en este móvil y se manda en orden. Si se corta la
  // conexión, se reintenta al volver o cada 3 s.
  const queue = useRef<{ tmp: number; at: number; e: ManagerEvent }[]>([]);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    const supabase = createClient();
    try {
      while (queue.current.length > 0) {
        const next = queue.current[0];
        const payload = toPayload(next.e, players);
        const { data, error } = await supabase.rpc("push_duel_event", { p_match: matchId, p_kind: next.e.k, p_payload: payload });
        if (error && !error.code) { setOffline(true); break; } // red: se reintenta
        setOffline(false);
        queue.current.shift(); // con un error de la base (p. ej. el duelo ya tiene resultado) no sirve reintentar
        if (!error) add({ id: data as number, author_id: players[me], kind: next.e.k, payload, created_at: new Date().toISOString() });
        bump();
      }
    } finally {
      sending.current = false;
    }
  }, [add, matchId, me, players]);

  useEffect(() => {
    const retry = setInterval(() => { if (queue.current.length) void flush(); }, 3000);
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => { clearInterval(retry); window.removeEventListener("online", onOnline); };
  }, [flush]);

  const push = useCallback((e: ManagerEvent) => {
    queue.current.push({ tmp: Date.now() + Math.random(), at: Date.now(), e });
    bump();
    void flush();
  }, [flush]);

  const pending = queue.current;
  const confirmed = rows.map((r) => fromRow(r, players));
  const lastId = confirmed.at(-1)?.id ?? 0;
  const events: StampedEvent[] = [
    ...confirmed,
    ...pending.map((p, i) => ({ id: lastId + i + 1, at: p.at, by: me, e: p.e })),
  ];
  return { events, push, syncing: pending.length > 0, offline };
}

export type { Row as DuelEventRow };
