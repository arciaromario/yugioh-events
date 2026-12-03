import type { SupabaseClient } from "@supabase/supabase-js";
import { matchesScore, parseSummary, type DuelSummary } from "@/lib/domain/duelSummary";

export interface StoredSummary { matchId: string; player1Id: string; summary: DuelSummary }

/**
 * Resúmenes del gestor (RF-109) de varias partidas. Solo los que cuadran con el marcador
 * guardado: si el resultado se puso o se corrigió a mano, el resumen no vale.
 */
export async function loadSummaries(supabase: SupabaseClient, matchIds: string[]): Promise<Map<string, StoredSummary>> {
  const out = new Map<string, StoredSummary>();
  if (matchIds.length === 0) return out;
  const { data, error } = await supabase
    .from("duel_summaries")
    .select("match_id, summary, match:matches(player1_id, player1_games, player2_games)")
    .in("match_id", matchIds);
  if (error) throw new Error(`No se pudieron cargar los resúmenes: ${error.message}`);
  for (const r of (data ?? []) as unknown as {
    match_id: string; summary: unknown; match: { player1_id: string; player1_games: number | null; player2_games: number | null } | null;
  }[]) {
    const s = parseSummary(r.summary);
    if (s && r.match && matchesScore(s, r.match.player1_games, r.match.player2_games)) {
      out.set(r.match_id, { matchId: r.match_id, player1Id: r.match.player1_id, summary: s });
    }
  }
  return out;
}
