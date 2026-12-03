"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

/**
 * Acciones del gestor (RF-101 a RF-112), para un duelo amistoso o una partida de torneo
 * (RF-110). Las reglas las comprueba Postgres; `back` es la pantalla que hay que refrescar.
 */
async function call(fn: string, args: Record<string, unknown>, back: string, ok: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: error.message };
  revalidatePath(back);
  revalidatePath("/duelos");
  revalidatePath("/mi-partida");
  return { ok };
}

export async function startManager(matchId: string, back: string, startingLp: number): Promise<ActionState> {
  return call("start_duel_session", { p_match: matchId, p_starting_lp: startingLp }, back, "Gestor abierto.");
}

export async function abandonManager(matchId: string, back: string): Promise<ActionState> {
  return call("abandon_duel_session", { p_match: matchId }, back, "Saliste del gestor. La partida sigue sin resultado.");
}

/** Guardado automático por acuerdo (RF-107): el servidor comprueba que los dos lo activaron y confirmaron. */
export async function finishManagerAuto(matchId: string, back: string): Promise<ActionState> {
  return call("finish_duel_auto", { p_match: matchId }, back, "Resultado guardado. El Elo ya está actualizado.");
}

/** Resultado con dos móviles sin guardado automático: el reporte de siempre, que confirma el rival. */
export async function reportFromManager(matchId: string, back: string, tournament: boolean, mine: number, theirs: number): Promise<ActionState> {
  return call(tournament ? "report_result" : "report_duel", { p_match: matchId, p_my_games: mine, p_their_games: theirs }, back,
    "Resultado enviado. Falta que tu rival lo confirme.");
}

/** Con un solo móvil (RF-112): queda pendiente de que lo confirme el rival o un admin. */
export async function reportOneDevice(matchId: string, back: string, mine: number, theirs: number): Promise<ActionState> {
  return call("report_duel_one_device", { p_match: matchId, p_my_games: mine, p_their_games: theirs }, back,
    "Resultado enviado. Tu rival lo confirma desde su móvil cuando pueda, o lo cierra un admin.");
}

/** Resumen del duelo (RF-109). Si falla no se bloquea nada: el resultado es lo que importa. */
export async function saveSummary(matchId: string, summary: unknown): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_duel_summary", { p_match: matchId, p_summary: summary });
  return error ? { error: error.message } : { ok: "Resumen guardado." };
}
