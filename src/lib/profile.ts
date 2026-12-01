import type { SupabaseClient } from "@supabase/supabase-js";
import type { EloPoint, PlayerStats, Profile, RecentTournament } from "./types";

export interface PlayerProfileData {
  profile: Profile;
  stats: PlayerStats;
  elo: EloPoint[];
  tournaments: RecentTournament[];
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

  const [stats, elo, regs] = await Promise.all([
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

  return {
    profile,
    stats: stats.data ?? EMPTY_STATS(profile.id),
    elo: ((elo.data ?? []) as EloPoint[]).reverse(),
    tournaments,
  };
}

export function winRate(s: Pick<PlayerStats, "wins" | "draws" | "losses">): number | null {
  const played = s.wins + s.draws + s.losses;
  return played ? Math.round((s.wins / played) * 100) : null;
}

export function ordinal(n: number): string {
  return `${n}.º`;
}
