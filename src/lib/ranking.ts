import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_ELO_CONFIG, replayElo, type EloConfig } from "./domain/elo";

export interface RankingRow {
  position: number;
  player: { id: string; alias: string; avatar_url: string | null };
  elo: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  titles: number;
  /** Cambio de Elo en su último torneo (RF-37); null si no hay. */
  lastDelta: number | null;
}

export interface Season {
  id: string;
  name: string;
  starts_on: string; // YYYY-MM-DD
  ends_on: string;
}

type Profile = { id: string; alias: string; avatar_url: string | null };

async function settings(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("app_settings")
    .select("elo_initial, k_base, k_provisional, provisional_games, ranking_min_matches")
    .single();
  const cfg: EloConfig = data
    ? { initial: data.elo_initial, kBase: data.k_base, kProvisional: data.k_provisional, provisionalGames: data.provisional_games }
    : DEFAULT_ELO_CONFIG;
  return { cfg, minMatches: data?.ranking_min_matches ?? 5 };
}

/** Suma los cambios del último torneo de cada jugador (o de su última racha seguida de duelos amistosos, con torneo null): rows en orden cronológico inverso. */
function lastTournamentDelta(rows: { player_id: string; delta: number; tournament_id: string | null }[]) {
  const last = new Map<string, { tournament: string | null; delta: number; closed: boolean }>();
  for (const r of rows) {
    const cur = last.get(r.player_id);
    if (!cur) last.set(r.player_id, { tournament: r.tournament_id, delta: r.delta, closed: false });
    else if (cur.closed) continue;
    // Solo el último evento seguido: en cuanto aparece otro, ese jugador queda cerrado.
    else if (cur.tournament === r.tournament_id) cur.delta += r.delta;
    else cur.closed = true;
  }
  return last;
}

function rank(rows: Omit<RankingRow, "position">[]): RankingRow[] {
  const sorted = [...rows].sort((a, b) => b.elo - a.elo || a.player.alias.localeCompare(b.player.alias));
  let position = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.elo !== sorted[i - 1].elo) position = i + 1; // empates comparten puesto
    return { ...r, position };
  });
}

/** Ranking histórico: el Elo de siempre (RF-37). */
export async function loadHistoricRanking(supabase: SupabaseClient): Promise<RankingRow[]> {
  const { minMatches } = await settings(supabase);
  const [{ data: profiles }, { data: stats }, { data: history }] = await Promise.all([
    supabase.from("profiles").select("id, alias, avatar_url, elo, matches_played").eq("is_active", true).neq("role", "admin").gte("matches_played", minMatches),
    supabase.from("player_stats").select("player_id, wins, draws, losses, titles"),
    supabase.from("elo_history").select("player_id, delta, created_at, match:matches(tournament_id)").order("created_at", { ascending: false }),
  ]);
  const byId = new Map((stats ?? []).map((s) => [s.player_id, s]));
  const last = lastTournamentDelta(((history ?? []) as unknown as { player_id: string; delta: number; match: { tournament_id: string | null } }[])
    .map((h) => ({ player_id: h.player_id, delta: h.delta, tournament_id: h.match.tournament_id })));

  return rank(((profiles ?? []) as (Profile & { elo: number; matches_played: number })[]).map((p) => {
    const s = byId.get(p.id);
    return {
      player: { id: p.id, alias: p.alias, avatar_url: p.avatar_url },
      elo: p.elo,
      matches: p.matches_played,
      wins: s?.wins ?? 0, draws: s?.draws ?? 0, losses: s?.losses ?? 0, titles: s?.titles ?? 0,
      lastDelta: last.get(p.id)?.delta ?? null,
    };
  }));
}

/**
 * Ranking de una temporada (RF-38): todos empiezan en el Elo inicial y se reproducen,
 * con la misma fórmula, solo las partidas confirmadas entre sus fechas.
 */
export async function loadSeasonRanking(supabase: SupabaseClient, season: Season): Promise<RankingRow[]> {
  const { cfg, minMatches } = await settings(supabase);
  const end = new Date(`${season.ends_on}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const from = `${season.starts_on}T00:00:00Z`, to = end.toISOString();

  const [{ data: rows }, { data: champs }] = await Promise.all([
    supabase.from("matches")
      .select(`player1_id, player2_id, player1_games, player2_games, tournament_id,
        p1:profiles!matches_player1_id_fkey(id, alias, avatar_url, is_active), p2:profiles!matches_player2_id_fkey(id, alias, avatar_url, is_active)`)
      .eq("status", "confirmed").eq("walkover", false).eq("counts_for_elo", true).not("player2_id", "is", null)
      .gte("confirmed_at", from).lt("confirmed_at", to)
      .order("confirmed_at").order("created_at").order("table_number"),
    supabase.from("registrations").select("player_id, tournaments!inner(status, starts_at)")
      .eq("final_position", 1).eq("tournaments.status", "finished")
      .gte("tournaments.starts_at", from).lt("tournaments.starts_at", to),
  ]);
  type M = { player1_id: string; player2_id: string; player1_games: number; player2_games: number; tournament_id: string | null;
    p1: Profile & { is_active: boolean }; p2: Profile & { is_active: boolean } };
  const matches = (rows ?? []) as unknown as M[];

  const { state, deltas } = replayElo(matches.map((m) => ({
    player1Id: m.player1_id, player2Id: m.player2_id,
    score1: m.player1_games > m.player2_games ? 1 : m.player1_games < m.player2_games ? 0 : 0.5,
  })), cfg);

  const people = new Map<string, Profile & { is_active: boolean }>();
  const record = new Map<string, { w: number; d: number; l: number }>();
  const hist: { player_id: string; delta: number; tournament_id: string | null }[] = [];
  matches.forEach((m, i) => {
    people.set(m.p1.id, m.p1); people.set(m.p2.id, m.p2);
    for (const [me, mine, theirs] of [[m.player1_id, m.player1_games, m.player2_games], [m.player2_id, m.player2_games, m.player1_games]] as const) {
      const r = record.get(me) ?? { w: 0, d: 0, l: 0 };
      if (mine > theirs) r.w++; else if (mine < theirs) r.l++; else r.d++;
      record.set(me, r);
      hist.push({ player_id: me, delta: deltas[i][me], tournament_id: m.tournament_id });
    }
  });
  const last = lastTournamentDelta(hist.reverse());
  const titles = new Map<string, number>();
  for (const c of champs ?? []) titles.set(c.player_id, (titles.get(c.player_id) ?? 0) + 1);

  return rank([...state.entries()]
    .filter(([id, s]) => s.matchesPlayed >= minMatches && people.get(id)?.is_active)
    .map(([id, s]) => {
      const p = people.get(id)!, r = record.get(id)!;
      return {
        player: { id: p.id, alias: p.alias, avatar_url: p.avatar_url },
        elo: s.rating, matches: s.matchesPlayed,
        wins: r.w, draws: r.d, losses: r.l, titles: titles.get(id) ?? 0,
        lastDelta: last.get(id)?.delta ?? null,
      };
    }));
}
