"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import type { PostAspect } from "@/lib/posts";

/**
 * Mensaje del error: las funciones de Postgres ya lo escriben para el jugador; si no
 * hay texto (p. ej. sin conexión), uno genérico.
 */
const msg = (e: { message?: string }, fallback: string) => e.message || fallback;

export interface NewPhoto { path: string; thumb_path: string; width: number; height: number; alt: string }

/** Publica cuando las fotos ya están en Storage (RF-115, RF-116). */
export async function createPost(input: {
  id: string; caption: string; aspect: PostAspect; commentsEnabled: boolean; photos: NewPhoto[];
}): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_post", {
    p_id: input.id, p_caption: input.caption, p_aspect: input.aspect,
    p_comments_enabled: input.commentsEnabled, p_photos: input.photos,
  });
  if (error) return { error: msg(error, "No se pudo publicar. Inténtalo de nuevo.") };
  revalidatePath("/publicaciones");
  return {};
}

export async function updatePost(postId: string, caption: string, commentsEnabled: boolean): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_post", { p_post: postId, p_caption: caption, p_comments_enabled: commentsEnabled });
  if (error) return { error: msg(error, "No se pudieron guardar los cambios.") };
  revalidatePath(`/publicaciones/${postId}`);
  return { ok: "Cambios guardados." };
}

/** Borra la publicación y sus fotos del bucket (RF-118). */
export async function deletePost(postId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_post", { p_post: postId });
  if (error) return { error: msg(error, "No se pudo borrar la publicación.") };
  const paths = (data ?? []) as string[];
  if (paths.length) await supabase.storage.from("posts").remove(paths);
  revalidatePath("/publicaciones");
  return {};
}

export async function toggleLike(postId: string): Promise<{ error?: string; liked?: boolean; likes?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_like", { p_post: postId });
  if (error) return { error: msg(error, "No se pudo guardar tu me gusta.") };
  return data as { liked: boolean; likes: number };
}

export async function addComment(postId: string, body: string, parentId: string | null): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_comment", { p_post: postId, p_body: body, p_parent: parentId });
  if (error) return { error: msg(error, "No se pudo enviar el comentario.") };
  revalidatePath(`/publicaciones/${postId}`);
  return {};
}

export async function deleteComment(postId: string, commentId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_comment", { p_comment: commentId });
  if (error) return { error: msg(error, "No se pudo borrar el comentario.") };
  revalidatePath(`/publicaciones/${postId}`);
  return {};
}

/** Reenvía a jugadores que sigues (RF-134, RF-135). */
export async function sharePost(postId: string, to: string[]): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("share_post", { p_post: postId, p_to: to });
  if (error) return { error: msg(error, "No se pudo enviar.") };
  const n = data as number;
  return { ok: n === 1 ? "Enviada a 1 jugador." : `Enviada a ${n} jugadores.` };
}

export async function reportContent(postId: string, commentId: string | null, reason: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_content", { p_post: postId, p_comment: commentId, p_reason: reason });
  if (error) return { error: msg(error, "No se pudo enviar la denuncia.") };
  return { ok: "Gracias. El admin lo revisará." };
}

/** Página siguiente del feed, para el desplazamiento infinito (RF-124). */
export async function loadFeedPage(page: number) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { loadFeed } = await import("@/lib/posts");
  return loadFeed(supabase, user.id, Math.min(Math.max(Math.floor(page), 1), 500));
}

/** Cuántas publicaciones de otros hay desde `since` (aviso «Hay publicaciones nuevas», RF-124). */
export async function countNewPosts(since: string): Promise<number> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || Number.isNaN(Date.parse(since))) return 0;
  const { count } = await supabase.from("posts").select("id", { count: "exact", head: true })
    .gt("created_at", since).neq("author_id", user.id).is("hidden_at", null);
  return count ?? 0;
}
