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
