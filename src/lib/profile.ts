import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDeckSummaries, type DeckSummary } from "./decks";
import type { EloPoint, PlayerStats, Profile, RecentMatch, RecentTournament } from "./types";

export interface PlayerProfileData {
  profile: Profile;
  stats: PlayerStats;
  elo: EloPoint[];
  tournaments: RecentTournament[];
  matches: RecentMatch[];
  decks: DeckSummary[];
}

const EMPTY_STATS = (id: string): PlayerStats => ({
  player_id: id, ranking_position: null, wins: 0, draws: 0, losses: 0, tournaments_played: 0, tops: 0, titles: 0,
});

/** Todo lo que muestra el perfil público (RF-08). Busca por id o por alias. */
export async function loadPlayerProfile(
  supabase: SupabaseClient,
  by: { id: string } | { alias: string },
): Promise<PlayerProfileData | null> {
  const query = supabase.from("profiles").select("*");
  const { data: profile } = await ("id" in by ? query.eq("id", by.id) : query.ilike("alias", by.alias))
    .maybeSingle<Profile>();
  if (!profile) return null;

  const [stats, elo, regs, recent, decks] = await Promise.all([
    supabase.from("player_stats").select("*").eq("player_id", profile.id).maybeSingle<PlayerStats>(),
    supabase
      .from("elo_history")
      .select("elo_before, elo_after, delta, created_at")
      .eq("player_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("registrations")
      .select("final_position, tournaments!inner(id, name, starts_at, status, top_cut)")
      .eq("player_id", profile.id)
      .eq("tournaments.status", "finished")
      .order("starts_at", { referencedTable: "tournaments", ascending: false })
      .limit(10),
    supabase
      .from("elo_history")
      .select(`delta, elo_after, created_at,
        match:matches!inner(id, player1_id, player1_games, player2_games, tournament_id, best_of,
          tournament:tournaments(name), round:rounds(number, phase),
          p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias))`)
      .eq("player_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(10),
    loadDeckSummaries(supabase, profile.id),
  ]);

  const rows = (regs.data ?? []) as unknown as {
    final_position: number | null;
    tournaments: { id: string; name: string; starts_at: string; top_cut: number | null };
  }[];

  // Número de participantes de cada torneo, para mostrar "3.º de 8".
  const ids = rows.map((r) => r.tournaments.id);
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data } = await supabase
      .from("registrations")
      .select("tournament_id")
      .in("tournament_id", ids)
      .in("status", ["confirmed", "dropped", "disqualified"]);
    for (const r of data ?? []) counts.set(r.tournament_id, (counts.get(r.tournament_id) ?? 0) + 1);
  }

  const tournaments: RecentTournament[] = rows
    .map((r) => ({
      id: r.tournaments.id,
      name: r.tournaments.name,
      starts_at: r.tournaments.starts_at,
      top_cut: r.tournaments.top_cut,
      final_position: r.final_position,
      players: counts.get(r.tournaments.id) ?? 0,
    }))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at));

  const matchRows = (recent.data ?? []) as unknown as {
    delta: number; elo_after: number; created_at: string;
    match: {
      id: string; player1_id: string; player1_games: number; player2_games: number; tournament_id: string | null;
      best_of: 1 | 3 | null;
      // Sin torneo ni ronda en un duelo amistoso.
      tournament: { name: string } | null; round: { number: number; phase: "swiss" | "top" } | null;
      p1: { alias: string }; p2: { alias: string } | null;
    };
  }[];
  const matches: RecentMatch[] = matchRows.map(({ delta, elo_after, created_at, match: m }) => {
    const iAmP1 = m.player1_id === profile.id;
    return {
      id: m.id,
      played_at: created_at,
      rival: (iAmP1 ? m.p2?.alias : m.p1.alias) ?? null,
      my_games: iAmP1 ? m.player1_games : m.player2_games,
      their_games: iAmP1 ? m.player2_games : m.player1_games,
      delta,
      elo_after,
      tournament_id: m.tournament_id,
      tournament: m.tournament?.name ?? "Duelo amistoso",
      round: m.round ? (m.round.phase === "top" ? "Top cut" : `Ronda ${m.round.number}`) : `Bo${m.best_of}`,
    };
  });

  return {
    profile,
    matches,
    stats: stats.data ?? EMPTY_STATS(profile.id),
    elo: ((elo.data ?? []) as EloPoint[]).reverse(),
    tournaments,
    decks,
  };
}

export function winRate(s: Pick<PlayerStats, "wins" | "draws" | "losses">): number | null {
  const played = s.wins + s.draws + s.losses;
  return played ? Math.round((s.wins / played) * 100) : null;
}

export function ordinal(n: number): string {
  return `${n}.º`;
}
