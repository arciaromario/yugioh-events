"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { recommendFormat } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { computeStandings } from "@/lib/domain/standings";
import { pairFirstRound, pairSwissRound, type Pairing } from "@/lib/domain/swiss";
import { topCutPairings } from "@/lib/domain/topcut";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament } from "@/lib/tournament";

/** Error de Postgres → mensaje para el usuario (las funciones ya lo lanzan en español). */
const fail = (e: { message: string } | null | undefined, fallback: string): ActionState => ({ error: e?.message || fallback });

/**
 * Sesión de quien gestiona. El permiso sobre el torneo lo comprueba Postgres en cada
 * función (can_manage_tournament, RF-60), así que aquí solo hace falta la sesión.
 */
async function manager() {
  const ctx = await getSessionProfile();
  if (!ctx.user) throw new Error("Sesión caducada. Vuelve a entrar.");
  return ctx;
}

function done(id: string, ok: string): ActionState {
  revalidatePath(`/organizar/torneos/${id}`);
  revalidatePath(`/torneos/${id}`);
  revalidatePath("/torneos");
  revalidatePath("/organizar");
  revalidatePath("/mi-partida");
  return { ok };
}

async function rpc(fn: string, args: Record<string, unknown>, id: string, ok: string, fallback: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const { error } = await supabase.rpc(fn, args);
    return error ? fail(error, fallback) : done(id, ok);
  } catch (e) {
    return fail(e as Error, fallback);
  }
}

// ── Inscripciones (RF-12, RF-13, RF-15) ──
export async function closeRegistration(id: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const { count } = await supabase.from("registrations").select("*", { count: "exact", head: true })
      .eq("tournament_id", id).eq("status", "confirmed");
    const players = count ?? 0;
    if (players < 4) return { error: `Se necesitan al menos 4 inscritos para cerrar (hay ${players}).` };
    const f = recommendFormat(players, (await loadSettings(supabase)).format_table);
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
  redirect("/organizar");
}

export async function publishTournament(id: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const { error } = await supabase.rpc("publish_tournament", { p_tournament: id });
    return error ? fail(error, "No se pudo publicar.") : done(id, "Torneo publicado. Ya se pueden reservar puestos.");
  } catch (e) {
    return fail(e as Error, "No se pudo publicar.");
  }
}

// ── Rondas (RF-14, RF-16, RF-31) ──
/** Inicia el torneo (ronda 1 al azar) o genera la siguiente ronda suiza por puntos. */
export async function generateRound(id: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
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
 * Rehace la ronda suiza en curso si aún no tiene resultados (RF-18): la ronda 1 se
 * sortea de nuevo y las siguientes se emparejan otra vez por puntos con los jugadores
 * activos (útil tras retirar a alguien o si alguien llega tarde).
 */
export async function repairRound(id: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const view = await loadTournament(supabase, id);
    if (!view?.current) return { error: "No hay una ronda en curso." };
    if (!view.canRepair) return { error: "La ronda ya tiene resultados: solo se puede rehacer sin resultados." };
    const { tournament: t, confirmed } = view;
    const playerIds = confirmed.map((r) => r.player.id);
    let pairings: Pairing[];
    if (t.current_round === 1) {
      pairings = pairFirstRound(playerIds);
    } else {
      // Solo las rondas anteriores: la en curso se va a borrar.
      const results = view.rounds
        .filter((r) => r.phase === "swiss" && r.number < t.current_round)
        .flatMap((r) => r.matches.filter((m) => m.status === "confirmed").map((m) => ({
          round: r.number, player1Id: m.p1.id, player2Id: m.p2?.id ?? null, player1Games: m.p1Games ?? 0, player2Games: m.p2Games ?? 0,
        })));
      pairings = pairSwissRound(computeStandings(playerIds, results));
    }
    const { error } = await supabase.rpc("repair_round", {
      p_tournament: id,
      p_pairings: pairings.map((p) => ({ table: p.table, p1: p.player1Id, p2: p.player2Id })),
    });
    return error ? fail(error, "No se pudo rehacer la ronda.") : done(id, `Ronda ${t.current_round} emparejada de nuevo.`);
  } catch (e) {
    return fail(e as Error, "No se pudo rehacer la ronda.");
  }
}

/**
 * Quien gestiona el torneo pone y confirma el resultado de una partida no cerrada:
 * pendiente, por confirmar (valida lo reportado u otro marcador) o en disputa. Aplica
 * el Elo. Postgres impide decidir una partida propia (RF-61).
 */
export async function adminSetResult(id: string, matchId: string, p1Games: number, p2Games: number) {
  return rpc(
    "admin_set_result",
    { p_match: matchId, p_player1_games: p1Games, p_player2_games: p2Games },
    id, "Resultado confirmado.", "No se pudo confirmar el resultado.",
  );
}

// ── Top cut y cierre (RF-17, RF-20) ──
/**
 * Cierra la fase suiza: guarda la clasificación y, si hay top, empareja la primera
 * ronda por posición (1-4, 2-3…); sin top, el torneo se cierra con las posiciones del suizo.
 * A partir de ahí el top avanza solo al confirmarse cada ronda.
 */
export async function closeSwiss(id: string): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const view = await loadTournament(supabase, id);
    if (!view) return { error: "Torneo no encontrado." };
    if (!view.swissFinished) return { error: "La fase suiza aún no ha terminado." };
    const { tournament: t, standings, registrations, statusOf } = view;

    // Orden del suizo: la clasificación y, por si alguien no jugó, el resto al final.
    const ranking = standings.map((s) => s.playerId);
    for (const r of registrations) {
      if (r.status !== "waitlist" && !ranking.includes(r.player.id)) ranking.push(r.player.id);
    }
    const top = t.top_cut ?? 0;
    const eligible = ranking.filter((pid) => statusOf[pid] === "confirmed");
    if (top > eligible.length) {
      return { error: `Para un top ${top} hacen falta ${top} jugadores activos y quedan ${eligible.length}.` };
    }
    const pairings = top ? topCutPairings(eligible, top).map((p) => ({ table: p.table, p1: p.player1Id, p2: p.player2Id })) : [];

    const { error } = await supabase.rpc("close_swiss", { p_tournament: id, p_ranking: ranking, p_pairings: pairings });
    if (error) return fail(error, "No se pudo cerrar la fase suiza.");
    return done(id, top ? `¡Top ${top} emparejado! Avanza solo al confirmarse cada ronda.` : "Torneo finalizado con las posiciones del suizo.");
  } catch (e) {
    return fail(e as Error, "No se pudo cerrar la fase suiza.");
  }
}

/** Corrige una partida confirmada de la ronda en curso y recalcula el Elo (RF-18, RF-36). */
export async function correctResult(id: string, matchId: string, p1Games: number, p2Games: number) {
  return rpc(
    "correct_result",
    { p_match: matchId, p_player1_games: p1Games, p_player2_games: p2Games },
    id, "Resultado corregido y Elo recalculado.", "No se pudo corregir el resultado.",
  );
}

/** Retira o descalifica a un jugador: deja de emparejarse y su partida abierta la gana el rival (RF-19). */
export async function dropPlayer(id: string, playerId: string, disqualify: boolean) {
  return rpc(
    "drop_player",
    { p_tournament: id, p_player: playerId, p_disqualify: disqualify },
    id, disqualify ? "Jugador descalificado." : "Jugador retirado del torneo.", "No se pudo retirar al jugador.",
  );
}

// ── Editar (RF-11) ──
export async function updateTournament(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { supabase } = await manager();
    const text = (k: string) => String(form.get(k) ?? "").trim();
    const { error } = await supabase.rpc("update_tournament", {
      p_tournament: id,
      p_name: text("name"),
      p_starts_at: text("starts_at"),
      p_location: text("location"),
      p_game_format: text("game_format"),
      p_best_of: Number(form.get("best_of")),
      p_capacity: Number(form.get("capacity")),
      p_deadline: text("registration_deadline"),
      p_description: text("description"),
    });
    return error ? fail(error, "No se pudo guardar.") : done(id, "Cambios guardados.");
  } catch (e) {
    return fail(e as Error, "No se pudo guardar.");
  }
}

// ── Co-organizadores (RF-68) ──
export async function addCoOrganizer(id: string, userId: string) {
  return rpc("add_tournament_co", { p_tournament: id, p_user: userId }, id, "Co-organizador añadido.", "No se pudo añadir.");
}

export async function removeCoOrganizer(id: string, userId: string) {
  return rpc("remove_tournament_co", { p_tournament: id, p_user: userId }, id, "Co-organizador quitado.", "No se pudo quitar.");
}
