import type { SupabaseClient } from "@supabase/supabase-js";
import { duelPhase, type ChallengeStatus, type DuelMatchStatus, type DuelPhase } from "@/lib/domain/duels";

export interface DuelPlayer { id: string; alias: string; avatar_url: string | null; elo: number }

/** Un reto con su partida (si se aceptó), listo para pintar. */
export interface Duel {
  id: string;
  status: ChallengeStatus;
  bestOf: 1 | 3;
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  expiresAt: string;
  from: DuelPlayer;
  to: DuelPlayer;
  deck: { id: string; name: string } | null;
  match: {
    id: string;
    status: DuelMatchStatus;
    player1Games: number | null;
    player2Games: number | null;
    reportedBy: string | null;
    countsForElo: boolean;
    confirmedAt: string | null;
    /** Cambio de Elo por jugador, si el duelo contó. */
    delta: Record<string, number>;
  } | null;
}

type Raw = {
  id: string; status: ChallengeStatus; best_of: 1 | 3; message: string | null;
  created_at: string; responded_at: string | null; expires_at: string;
  from: DuelPlayer; to: DuelPlayer; deck: { id: string; name: string } | null;
  match: RawMatch | RawMatch[] | null;
};
type RawMatch = {
  id: string; status: DuelMatchStatus; player1_games: number | null; player2_games: number | null;
  reported_by: string | null; counts_for_elo: boolean; confirmed_at: string | null;
  elo: { player_id: string; delta: number }[];
};

const SELECT = `id, status, best_of, message, created_at, responded_at, expires_at,
  from:profiles!challenges_from_id_fkey(id, alias, avatar_url, elo),
  to:profiles!challenges_to_id_fkey(id, alias, avatar_url, elo),
  deck:decks(id, name),
  match:matches(id, status, player1_games, player2_games, reported_by, counts_for_elo, confirmed_at,
    elo:elo_history(player_id, delta))`;

function toDuel(r: Raw): Duel {
  const m = Array.isArray(r.match) ? r.match[0] ?? null : r.match;
  return {
    id: r.id, status: r.status, bestOf: r.best_of, message: r.message,
    createdAt: r.created_at, respondedAt: r.responded_at, expiresAt: r.expires_at,
    from: r.from, to: r.to, deck: r.deck,
    match: m && {
      id: m.id, status: m.status, player1Games: m.player1_games, player2Games: m.player2_games,
      reportedBy: m.reported_by, countsForElo: m.counts_for_elo, confirmedAt: m.confirmed_at,
      delta: Object.fromEntries(m.elo.map((e) => [e.player_id, e.delta])),
    },
  };
}

/** Fase del duelo vista desde `me`. */
export function phaseOf(d: Duel, me: string | null): DuelPhase {
  return duelPhase({
    status: d.status, fromId: d.from.id, toId: d.to.id, expiresAt: d.expiresAt,
    match: d.match && { status: d.match.status, reportedBy: d.match.reportedBy },
  }, me);
}

/** Juegos de cada lado desde `me` (quien retó es player1 en la partida). */
export function scoreFor(d: Duel, me: string): { mine: number; theirs: number } | null {
  if (!d.match || d.match.player1Games === null || d.match.player2Games === null) return null;
  const iAmP1 = d.from.id === me;
  return {
    mine: iAmP1 ? d.match.player1Games : d.match.player2Games,
    theirs: iAmP1 ? d.match.player2Games : d.match.player1Games,
  };
}

export async function loadDuel(supabase: SupabaseClient, id: string): Promise<Duel | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from("challenges").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el duelo: ${error.message}`);
  return data ? toDuel(data as unknown as Raw) : null;
}

/**
 * Duelos del jugador para la pantalla Jugar: los abiertos (cualquier antigüedad) y los
 * últimos cerrados. La RLS ya limita los retos a los suyos.
 */
export async function loadMyDuels(supabase: SupabaseClient, me: string) {
  const mine = `from_id.eq.${me},to_id.eq.${me}`;
  const [open, closed] = await Promise.all([
    supabase.from("challenges").select(SELECT).or(mine).in("status", ["pending", "accepted"])
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("challenges").select(SELECT).or(mine).in("status", ["accepted", "declined", "cancelled", "expired"])
      .order("created_at", { ascending: false }).limit(30),
  ]);
  const failed = open.error ?? closed.error;
  if (failed) throw new Error(`No se pudieron cargar tus duelos: ${failed.message}`);
  const all = [...(open.data ?? []), ...(closed.data ?? [])] as unknown as Raw[];
  const seen = new Set<string>();
  const duels = all.filter((r) => !seen.has(r.id) && seen.add(r.id)).map(toDuel);
  return duels.map((d) => ({ duel: d, phase: phaseOf(d, me) }));
}
