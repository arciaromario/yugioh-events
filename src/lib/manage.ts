import type { SupabaseClient } from "@supabase/supabase-js";
import { MIN_PLAYERS } from "./domain/format";
import type { Tournament } from "./types";

/** Torneo con lo que necesita el panel del organizador y la supervisión del admin. */
export interface ManagedTournament extends Tournament {
  players: number;
  owner: { id: string; alias: string } | null;
  /** Progreso de la ronda en curso, si el torneo está en juego. */
  progress: { done: number; total: number } | null;
}

export type OpenMatch = {
  id: string; status: "reported" | "disputed"; reported_at: string | null; table_number: number;
  player1_games: number | null; player2_games: number | null;
  tournament: { id: string; name: string; status: string };
  round: { number: number; phase: "swiss" | "top" };
  p1: { alias: string }; p2: { alias: string } | null;
};

export const ACTIVE = ["draft", "published", "registration_closed", "swiss", "top_cut"] as const;

/**
 * Torneos con su número de inscritos, su dueño y el progreso de la ronda en curso.
 * `onlyMine` deja solo los que organiza el usuario (dueño o co-organizador).
 */
export async function loadManagedTournaments(
  supabase: SupabaseClient,
  { userId, onlyMine, statuses }: { userId: string; onlyMine: boolean; statuses?: readonly string[] },
): Promise<ManagedTournament[]> {
  let ids: string[] | null = null;
  if (onlyMine) {
    const { data } = await supabase.from("tournament_staff").select("tournament_id").eq("user_id", userId);
    ids = (data ?? []).map((r) => r.tournament_id);
    if (ids.length === 0) return [];
  }
  let q = supabase.from("tournaments")
    .select("*, registrations(count), staff:tournament_staff(kind, user:profiles!tournament_staff_user_id_fkey(id, alias))")
    .eq("registrations.status", "confirmed")
    .order("starts_at", { ascending: false });
  if (ids) q = q.in("id", ids);
  if (statuses) q = q.in("status", statuses);
  const { data } = await q;
  const rows = (data ?? []) as (Tournament & {
    registrations: { count: number }[];
    staff: { kind: "owner" | "co"; user: { id: string; alias: string } | null }[];
  })[];

  const playing = rows.filter((t) => t.status === "swiss" || t.status === "top_cut");
  const progress = new Map<string, { done: number; total: number }>();
  if (playing.length) {
    const { data: ms } = await supabase.from("matches").select("status, tournament_id, round:rounds!inner(number)")
      .in("tournament_id", playing.map((t) => t.id));
    for (const m of (ms ?? []) as unknown as { status: string; tournament_id: string; round: { number: number } }[]) {
      const t = playing.find((x) => x.id === m.tournament_id);
      if (!t || m.round.number !== t.current_round) continue;
      const p = progress.get(t.id) ?? { done: 0, total: 0 };
      p.total += 1;
      if (m.status === "confirmed") p.done += 1;
      progress.set(t.id, p);
    }
  }

  return rows.map(({ registrations, staff, ...t }) => ({
    ...t,
    players: registrations[0]?.count ?? 0,
    owner: staff.find((s) => s.kind === "owner")?.user ?? null,
    progress: progress.get(t.id) ?? null,
  }));
}

/** Partidas por confirmar o en disputa de torneos en juego. */
export async function loadOpenMatches(supabase: SupabaseClient, tournamentIds?: string[]): Promise<OpenMatch[]> {
  if (tournamentIds && tournamentIds.length === 0) return [];
  let q = supabase.from("matches")
    .select(`id, status, reported_at, table_number, player1_games, player2_games,
      tournament:tournaments!inner(id, name, status), round:rounds(number, phase),
      p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias)`)
    .in("status", ["reported", "disputed"])
    .in("tournament.status", ["swiss", "top_cut"])
    .order("reported_at");
  if (tournamentIds) q = q.in("tournament_id", tournamentIds);
  const { data } = await q;
  return (data ?? []) as unknown as OpenMatch[];
}

/** Qué pide acción en un torneo, si algo (RF-65). */
export function nextStep(t: ManagedTournament): { text: string; urgent: boolean } | null {
  if (t.status === "registration_closed" && t.players < MIN_PLAYERS) {
    return { text: `Inscripciones cerradas con ${t.players} jugadores: reabre, inscribe a alguien o cancela.`, urgent: true };
  }
  if (t.status === "registration_closed") return { text: `${t.players} inscritos: listo para iniciar.`, urgent: false };
  if (t.status === "draft") return { text: "Borrador: publícalo para abrir las reservas.", urgent: false };
  if (t.progress && t.progress.total > 0 && t.progress.done === t.progress.total) {
    if (t.status === "swiss" && t.swiss_rounds && t.current_round < t.swiss_rounds) {
      return { text: `Ronda ${t.current_round} completa: genera la ronda ${t.current_round + 1}.`, urgent: false };
    }
    if (t.status === "swiss") {
      return { text: t.top_cut ? `Suizo terminado: pasa al top ${t.top_cut}.` : "Suizo terminado: finaliza el torneo.", urgent: false };
    }
  }
  return null;
}

/** Línea de estado bajo el nombre de un torneo. */
export function statusLine(t: ManagedTournament, deadline: string): string {
  switch (t.status) {
    case "published": return `${t.players}/${t.capacity} inscritos · cierra el ${deadline}`;
    case "draft": return "Borrador: aún no se ve";
    case "registration_closed": return `${t.players} inscritos`;
    case "swiss":
    case "top_cut": return t.progress ? `Ronda ${t.current_round}: ${t.progress.done}/${t.progress.total} confirmadas` : `Ronda ${t.current_round}`;
    case "finished": return `${t.players} jugadores · finalizado`;
    case "cancelled": return "Cancelado";
  }
}
