"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { recommendFormat } from "@/lib/domain/format";
import { computeStandings } from "@/lib/domain/standings";
import { pairFirstRound, pairSwissRound, type Pairing } from "@/lib/domain/swiss";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament } from "@/lib/tournament";

/** Postgres error → message for the user (functions throw it already written in Spanish). */
const fail = (e: { message: string } | null | undefined, fallback: string): ActionState => ({ error: e?.message || fallback });

async function admin() {
  const ctx = await getSessionProfile();
  if (ctx.profile?.role !== "admin") throw new Error("Solo el admin puede hacer esto");
  return ctx;
}

function done(id: string, ok: string): ActionState {
  revalidatePath(`/torneos/${id}`);
  revalidatePath("/torneos");
  revalidatePath("/mi-partida");
  return { ok };
}

async function rpc(fn: string, args: Record<string, unknown>, id: string, ok: string, fallback: string): Promise<ActionState> {
  try {
    const { supabase } = await admin();
    const { error } = await supabase.rpc(fn, args);
    return error ? fail(error, fallback) : done(id, ok);
  } catch (e) {
    return fail(e as Error, fallback);
  }
}

// ── Registration (RF-12, RF-13, RF-15) ──
export async function closeRegistration(id: string): Promise<ActionState> {
  try {
    const { supabase } = await admin();
    const { count } = await supabase.from("registrations").select("*", { count: "exact", head: true })
      .eq("tournament_id", id).eq("status", "confirmed");
    const players = count ?? 0;
    if (players < 4) return { error: `Se necesitan al menos 4 inscritos para cerrar (hay ${players}).` };
    const f = recommendFormat(players);
    const { error } = await supabase.rpc("close_registration", { p_tournament: id, p_rounds: f.swissRounds, p_top: f.topCut });
    return error ? fail(error, "No se pudieron cerrar las inscripciones.")
      : done(id, `Inscripciones cerradas. Propuesta para ${players} jugadores: ${f.swissRounds} rondas y top ${f.topCut}.`);
  } catch (e) {
    return fail(e as Error, "No se pudieron cerrar las inscripciones.");
  }
}

export async function reopenRegistration(id: string) {
  return rpc("reopen_registration", { p_tournament: id }, id, "Inscripciones abiertas de nuevo.", "No se pudieron reabrir.");
}

export async function setStructure(id: string, rounds: number, top: number) {
  return rpc("set_structure", { p_tournament: id, p_rounds: rounds, p_top: top }, id, "Estructura guardada.", "No se pudo guardar la estructura.");
}

export async function addPlayer(id: string, playerId: string) {
  return rpc("admin_add_registration", { p_tournament: id, p_player: playerId }, id, "Jugador inscrito.", "No se pudo inscribir.");
}

export async function removePlayer(id: string, playerId: string) {
  return rpc("admin_remove_registration", { p_tournament: id, p_player: playerId }, id, "Jugador quitado del torneo.", "No se pudo quitar.");
}

export async function cancelTournament(id: string): Promise<ActionState> {
  const res = await rpc("cancel_tournament", { p_tournament: id }, id, "Torneo cancelado.", "No se pudo cancelar.");
  if (res?.error) return res;
  redirect("/torneos?tab=finalizados");
}

export async function publishTournament(id: string): Promise<ActionState> {
  try {
    const { supabase } = await admin();
    const { error } = await supabase.from("tournaments").update({ status: "published" }).eq("id", id).eq("status", "draft");
    return error ? fail(error, "No se pudo publicar.") : done(id, "Torneo publicado. Ya se pueden reservar puestos.");
  } catch (e) {
    return fail(e as Error, "No se pudo publicar.");
  }
}

// ── Rounds (RF-14, RF-16, RF-31) ──
/** Starts the tournament (random round 1) or generates the next Swiss round by points. */
export async function generateRound(id: string): Promise<ActionState> {
  try {
    const { supabase } = await admin();
    const view = await loadTournament(supabase, id);
    if (!view) return { error: "Torneo no encontrado." };
    const { tournament: t, confirmed } = view;
    const playerIds = confirmed.map((r) => r.player.id);
    const number = t.status === "registration_closed" ? 1 : t.current_round + 1;

    let pairings: Pairing[];
    if (number === 1) {
      pairings = pairFirstRound(playerIds);
    } else {
      const results = view.rounds
        .filter((r) => r.phase === "swiss")
        .flatMap((r) => r.matches.filter((m) => m.status === "confirmed").map((m) => ({
          round: r.number, player1Id: m.p1.id, player2Id: m.p2?.id ?? null, player1Games: m.p1Games ?? 0, player2Games: m.p2Games ?? 0,
        })));
      pairings = pairSwissRound(computeStandings(playerIds, results));
    }

    const { error } = await supabase.rpc("create_round", {
      p_tournament: id,
      p_number: number,
      p_pairings: pairings.map((p) => ({ table: p.table, p1: p.player1Id, p2: p.player2Id })),
    });
    if (error) return fail(error, "No se pudo generar la ronda.");
    return done(id, number === 1 ? "¡Torneo iniciado! Ronda 1 emparejada." : `Ronda ${number} emparejada.`);
  } catch (e) {
    return fail(e as Error, "No se pudo generar la ronda.");
  }
}

/**
 * El admin pone y confirma el resultado de una partida no cerrada: pendiente,
 * por confirmar (valida lo reportado u otro marcador) o en disputa. Aplica el Elo.
 */
export async function adminSetResult(id: string, matchId: string, p1Games: number, p2Games: number) {
  return rpc(
    "admin_set_result",
    { p_match: matchId, p_player1_games: p1Games, p_player2_games: p2Games },
    id, "Resultado confirmado.", "No se pudo confirmar el resultado.",
  );
}

// ── Edit (RF-11) ──
export async function updateTournament(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { supabase } = await admin();
    const text = (k: string) => String(form.get(k) ?? "").trim();
    const { error } = await supabase
      .from("tournaments")
      .update({
        name: text("name"),
        starts_at: text("starts_at"),
        registration_deadline: text("registration_deadline"),
        location: text("location") || null,
        game_format: text("game_format"),
        best_of: Number(form.get("best_of")),
        capacity: Number(form.get("capacity")),
        description: text("description") || null,
      })
      .eq("id", id)
      .in("status", ["draft", "published", "registration_closed"]);
    if (error) return fail(error, "No se pudo guardar.");
  } catch (e) {
    return fail(e as Error, "No se pudo guardar.");
  }
  revalidatePath(`/torneos/${id}`);
  redirect(`/torneos/${id}`);
}
