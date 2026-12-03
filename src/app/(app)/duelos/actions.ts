"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { endOfTodayIso } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/i;

function refresh(challengeId?: string) {
  revalidatePath("/duelos");
  if (challengeId) revalidatePath(`/duelos/${challengeId}`);
}

/** Lanza un reto (RF-79). Las reglas (límites, rival activo, deck propio) las valida Postgres. */
export async function sendChallenge(_: ActionState, form: FormData): Promise<ActionState> {
  const rival = text(form, "rival");
  const bestOf = Number(text(form, "best_of"));
  const deck = text(form, "deck");
  const message = text(form, "message");
  const rematchOf = text(form, "rematch_of");
  if (!UUID.test(rival)) return { error: "Elige a quién quieres retar." };
  if (bestOf !== 1 && bestOf !== 3) return { error: "Elige Bo1 o Bo3." };
  if (message.length > 200) return { error: "El mensaje admite como máximo 200 caracteres." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_challenge", {
    p_to: rival, p_best_of: bestOf, p_message: message || null,
    p_deck: UUID.test(deck) ? deck : null, p_rematch_of: UUID.test(rematchOf) ? rematchOf : null,
  });
  if (error) return { error: error.message };
  refresh();
  redirect(`/duelos/${data}`);
}

const eloField = (f: FormData, k: string) => {
  const v = text(f, k);
  return v === "" ? null : Number(v);
};

/**
 * Publica un reto abierto (RF-85): sin rival, con franja de Elo opcional. Caduca al final
 * del día en la zona de la app (como mínimo dentro de una hora).
 */
export async function sendOpenChallenge(_: ActionState, form: FormData): Promise<ActionState> {
  const bestOf = Number(text(form, "best_of"));
  const deck = text(form, "deck");
  const message = text(form, "message");
  const min = eloField(form, "elo_min");
  const max = eloField(form, "elo_max");
  if (bestOf !== 1 && bestOf !== 3) return { error: "Elige Bo1 o Bo3." };
  if (message.length > 200) return { error: "El mensaje admite como máximo 200 caracteres." };
  for (const v of [min, max]) {
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 5000)) return { error: "El Elo tiene que ser un número entre 0 y 5000." };
  }
  if (min !== null && max !== null && min > max) return { error: "El Elo mínimo no puede ser mayor que el máximo." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_open_challenge", {
    p_best_of: bestOf, p_expires_at: endOfTodayIso(), p_elo_min: min, p_elo_max: max,
    p_message: message || null, p_deck: UUID.test(deck) ? deck : null,
  });
  if (error) return { error: error.message };
  refresh();
  redirect(`/duelos/${data}`);
}

/** Aceptar un reto abierto: el primero que llega es el rival. */
export async function acceptOpenChallenge(challengeId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_open_challenge", { p_challenge: challengeId });
  if (error) return { error: error.message };
  refresh(challengeId);
  redirect(`/duelos/${challengeId}`);
}

/** Revancha con un toque (RF-84): el mismo formato, contra el mismo rival. */
export async function rematch(challengeId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { data: c } = await supabase.from("challenges").select("from_id, to_id, best_of").eq("id", challengeId).maybeSingle();
  if (!c || !c.to_id) return { error: "Duelo no encontrado." };
  const { data, error } = await supabase.rpc("send_challenge", {
    p_to: c.from_id === user.id ? c.to_id : c.from_id, p_best_of: c.best_of, p_rematch_of: challengeId,
  });
  if (error) return { error: error.message };
  refresh(challengeId);
  redirect(`/duelos/${data}`);
}

/** Duelos con Elo que te quedan esta semana contra un rival (para avisar antes de retar). */
export async function duelEloLeft(rival: string): Promise<number | null> {
  if (!UUID.test(rival)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("duel_elo_left", { p_rival: rival });
  return error ? null : (data as number);
}

async function call(fn: string, args: Record<string, unknown>, challengeId: string, ok: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: error.message };
  refresh(challengeId);
  return { ok };
}

export async function respondChallenge(challengeId: string, accept: boolean): Promise<ActionState> {
  return call("respond_challenge", { p_challenge: challengeId, p_accept: accept }, challengeId,
    accept ? "Reto aceptado. ¡A jugar!" : "Reto rechazado.");
}

export async function cancelChallenge(challengeId: string): Promise<ActionState> {
  return call("cancel_challenge", { p_challenge: challengeId }, challengeId, "Cancelado.");
}

export async function reportDuel(challengeId: string, matchId: string, mine: number, theirs: number): Promise<ActionState> {
  return call("report_duel", { p_match: matchId, p_my_games: mine, p_their_games: theirs }, challengeId,
    "Resultado enviado. Falta que tu rival lo confirme.");
}

export async function confirmDuel(challengeId: string, matchId: string): Promise<ActionState> {
  return call("confirm_duel", { p_match: matchId }, challengeId, "Resultado confirmado.");
}

export async function disputeDuel(challengeId: string, matchId: string): Promise<ActionState> {
  return call("dispute_duel", { p_match: matchId }, challengeId, "Disputa enviada. Un admin decidirá el resultado.");
}

export async function adminResolveDuel(challengeId: string, matchId: string, p1: number, p2: number): Promise<ActionState> {
  return call("admin_resolve_duel", { p_match: matchId, p_player1_games: p1, p_player2_games: p2 }, challengeId,
    "Duelo cerrado con ese resultado.");
}

export async function adminVoidDuel(challengeId: string, matchId: string): Promise<ActionState> {
  return call("admin_void_duel", { p_match: matchId }, challengeId, "Duelo anulado.");
}

/** Resultado desde el gestor con un solo móvil (RF-112): queda pendiente de que lo confirme el rival o un admin. */
export async function reportDuelOneDevice(challengeId: string, matchId: string, mine: number, theirs: number): Promise<ActionState> {
  return call("report_duel_one_device", { p_match: matchId, p_my_games: mine, p_their_games: theirs }, challengeId,
    "Resultado enviado. Tu rival lo confirma desde su móvil cuando pueda, o lo cierra un admin.");
}

/** Guardado automático por acuerdo (RF-107): el servidor comprueba que los dos lo activaron y confirmaron. */
export async function finishDuelAuto(challengeId: string, matchId: string): Promise<ActionState> {
  return call("finish_duel_auto", { p_match: matchId }, challengeId, "Duelo guardado. El Elo ya está actualizado.");
}

export async function startDuelSession(challengeId: string, matchId: string, startingLp: number): Promise<ActionState> {
  return call("start_duel_session", { p_match: matchId, p_starting_lp: startingLp }, challengeId, "Gestor abierto.");
}

export async function abandonDuelSession(challengeId: string, matchId: string): Promise<ActionState> {
  return call("abandon_duel_session", { p_match: matchId }, challengeId, "Saliste del gestor. El duelo sigue sin resultado.");
}
