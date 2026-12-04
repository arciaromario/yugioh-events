import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAchievements } from "@/lib/achievements";

/** Victorias, derrotas y empates. */
export interface WLD { wins: number; losses: number; draws: number }

/** Lo que devuelve player_record() (RF-93). */
export interface PlayerRecord {
  all: WLD;
  tournament: WLD;
  duel: WLD;
  streak: { kind: "win" | "loss" | null; n: number };
  best_streak: number;
}

export async function loadPlayerRecord(supabase: SupabaseClient, playerId: string): Promise<PlayerRecord | null> {
  const { data } = await supabase.rpc("player_record", { p_player: playerId });
  return (data ?? null) as PlayerRecord | null;
}

/** Seguidores, seguidos y, si mira otro jugador, si le sigue o le ha bloqueado (RF-97, RF-98). */
export interface SocialState {
  followers: number;
  following: number;
  /** Publicaciones visibles (RF-121). */
  posts: number;
  iFollow: boolean;
  iBlocked: boolean;
}

export async function loadSocial(supabase: SupabaseClient, playerId: string, viewerId: string | null): Promise<SocialState> {
  const [followers, following, mine, block, posts] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("followee_id", playerId),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", playerId),
    viewerId && viewerId !== playerId
      ? supabase.from("follows").select("followee_id").eq("follower_id", viewerId).eq("followee_id", playerId).maybeSingle()
      : Promise.resolve({ data: null }),
    viewerId && viewerId !== playerId
      ? supabase.from("blocks").select("blocked_id").eq("blocker_id", viewerId).eq("blocked_id", playerId).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", playerId).is("hidden_at", null),
  ]);
  return {
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    posts: posts.count ?? 0,
    iFollow: Boolean(mine.data),
    iBlocked: Boolean(block.data),
  };
}

/** Récord de cada deck (vista deck_records, RF-95). */
export async function loadDeckRecords(supabase: SupabaseClient, deckIds: string[]): Promise<Map<string, WLD>> {
  if (!deckIds.length) return new Map();
  const { data } = await supabase.from("deck_records").select("deck_id, wins, losses, draws").in("deck_id", deckIds);
  return new Map((data ?? []).map((r) => [r.deck_id as string, { wins: r.wins, losses: r.losses, draws: r.draws } as WLD]));
}

/** «5 V · 2 D» (y los empates solo si los hay). */
export const recordLabel = (r: WLD) =>
  `${r.wins} V · ${r.losses} D${r.draws ? ` · ${r.draws} E` : ""}`;

/** Una línea de la actividad de los jugadores que sigues (activity_feed(), RF-97). */
export interface ActivityItem {
  at: string;
  actor_id: string;
  actor_alias: string;
  actor_avatar: string | null;
  kind: "recipe" | "title" | "achievement" | "duel";
  label: string;
  detail: string | null;
  url: string;
}

export async function loadActivity(supabase: SupabaseClient, limit = 30): Promise<ActivityItem[]> {
  const { data } = await supabase.rpc("activity_feed", { p_limit: limit });
  return (data ?? []) as ActivityItem[];
}

/** Todo lo de la fase 4 que necesita el perfil (RF-93, RF-95 a RF-98). */
export async function loadProfileExtras(supabase: SupabaseClient, playerId: string, viewerId: string | null, deckIds: string[]) {
  const [record, achievements, social, deckRecords] = await Promise.all([
    loadPlayerRecord(supabase, playerId),
    loadAchievements(supabase, playerId),
    loadSocial(supabase, playerId, viewerId),
    loadDeckRecords(supabase, deckIds),
  ]);
  return { record, achievements, social, deckRecords };
}
