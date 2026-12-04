"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

async function me() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Seguir o dejar de seguir a un jugador (RF-97). */
export async function setFollow(playerId: string, alias: string, on: boolean): Promise<ActionState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { error } = on
    ? await supabase.from("follows").upsert({ follower_id: user.id, followee_id: playerId }, { ignoreDuplicates: true })
    : await supabase.from("follows").delete().eq("follower_id", user.id).eq("followee_id", playerId);
  if (error) return { error: on ? "No puedes seguir a este jugador." : error.message };
  revalidatePath(`/jugadores/${encodeURIComponent(alias)}`);
  revalidatePath("/torneos");
  return {};
}

/** Una persona de una lista de seguidores, seguidos o me gusta, y si tú la sigues. */
export interface PersonRow { id: string; alias: string; avatar_url: string | null; iFollow: boolean; isMe: boolean }

/** Marca a quién sigue quien mira y ordena por alias. */
async function withMyFollows(
  supabase: Awaited<ReturnType<typeof createClient>>, viewerId: string,
  people: { id: string; alias: string; avatar_url: string | null }[],
): Promise<PersonRow[]> {
  const ids = people.map((p) => p.id);
  const { data } = ids.length
    ? await supabase.from("follows").select("followee_id").eq("follower_id", viewerId).in("followee_id", ids)
    : { data: [] };
  const mine = new Set((data ?? []).map((r) => r.followee_id as string));
  return people
    .map((p) => ({ ...p, iFollow: mine.has(p.id), isMe: p.id === viewerId }))
    .sort((a, b) => a.alias.localeCompare(b.alias, "es"));
}

/** Seguidores o seguidos de un jugador (RF-121), para la lista que se abre al tocar el contador. */
export async function loadFollowList(playerId: string, kind: "followers" | "following"): Promise<PersonRow[]> {
  const { supabase, user } = await me();
  if (!user) return [];
  const { data } = kind === "followers"
    ? await supabase.from("follows").select("p:profiles!follows_follower_id_fkey(id, alias, avatar_url)").eq("followee_id", playerId).limit(1000)
    : await supabase.from("follows").select("p:profiles!follows_followee_id_fkey(id, alias, avatar_url)").eq("follower_id", playerId).limit(1000);
  const people = ((data ?? []) as unknown as { p: { id: string; alias: string; avatar_url: string | null } | null }[])
    .map((r) => r.p).filter((p): p is NonNullable<typeof p> => p !== null);
  return withMyFollows(supabase, user.id, people);
}

/** Quién dio me gusta a una publicación (RF-129). */
export async function loadLikers(postId: string): Promise<PersonRow[]> {
  const { supabase, user } = await me();
  if (!user) return [];
  const { data } = await supabase.from("post_likes")
    .select("p:profiles!post_likes_user_id_fkey(id, alias, avatar_url)").eq("post_id", postId).limit(1000);
  const people = ((data ?? []) as unknown as { p: { id: string; alias: string; avatar_url: string | null } | null }[])
    .map((r) => r.p).filter((p): p is NonNullable<typeof p> => p !== null);
  return withMyFollows(supabase, user.id, people);
}

/**
 * Bloquear o desbloquear (RF-98). Bloquear también deja de seguirse en los dos sentidos.
 * Solo lo sabe quien bloquea.
 */
export async function setBlock(playerId: string, alias: string, on: boolean): Promise<ActionState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { error } = on
    ? await supabase.from("blocks").upsert({ blocker_id: user.id, blocked_id: playerId }, { ignoreDuplicates: true })
    : await supabase.from("blocks").delete().eq("blocker_id", user.id).eq("blocked_id", playerId);
  if (error) return { error: error.message };
  revalidatePath(`/jugadores/${encodeURIComponent(alias)}`);
  return { ok: on ? `Has bloqueado a ${alias}. No podrá retarte ni seguirte.` : `Has desbloqueado a ${alias}.` };
}
