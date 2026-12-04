import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Publicaciones de fotos (RF-115 a RF-139, docs/extension-red-social.html). Las fotos
 * viven en el bucket público «posts»: <autor>/<publicación>/<n>.webp y <n>-t.webp.
 */
export const MAX_PHOTOS = 10;
export const CAPTION_MAX = 2200;
export const COMMENT_MAX = 500;
export const FEED_PAGE = 10;

export type PostAspect = "square" | "portrait";
/** Proporción ancho / alto de cada formato. */
export const ASPECT_RATIO: Record<PostAspect, number> = { square: 1, portrait: 4 / 5 };

export interface PostPhoto {
  position: number;
  path: string;
  thumb_path: string;
  width: number;
  height: number;
  alt: string | null;
}

export interface Post {
  id: string;
  author: { id: string; alias: string; avatar_url: string | null };
  caption: string | null;
  aspect: PostAspect;
  comments_enabled: boolean;
  likes_count: number;
  comments_count: number;
  created_at: string;
  edited_at: string | null;
  hidden_at: string | null;
  photos: PostPhoto[];
  liked: boolean;
}

export interface PostComment {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  deleted: boolean;
  author: { id: string; alias: string; avatar_url: string | null };
}

/** Publicaciones del perfil: la miniatura de la primera foto. */
export interface PostThumb {
  id: string;
  thumb: string;
  count: number;
  alt: string | null;
}

/** URL pública de una foto del bucket. */
export function postImageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/posts/${path}`;
}

const SELECT = `id, caption, aspect, comments_enabled, likes_count, comments_count, created_at, edited_at, hidden_at,
  author:profiles!posts_author_id_fkey(id, alias, avatar_url),
  photos:post_photos(position, path, thumb_path, width, height, alt)`;

type Row = Omit<Post, "liked">;

async function withLikes(supabase: SupabaseClient, rows: Row[], viewerId: string | null): Promise<Post[]> {
  const ids = rows.map((r) => r.id);
  const liked = new Set<string>();
  if (viewerId && ids.length) {
    const { data } = await supabase.from("post_likes").select("post_id").eq("user_id", viewerId).in("post_id", ids);
    for (const l of data ?? []) liked.add(l.post_id as string);
  }
  return rows.map((r) => ({ ...r, photos: [...r.photos].sort((a, b) => a.position - b.position), liked: liked.has(r.id) }));
}

/**
 * Inicio de Publicaciones (RF-124): lo tuyo y lo de quien sigues, de lo más nuevo a lo
 * más antiguo, por páginas (`before` es la fecha de la última que ya se ve).
 */
export async function loadFeed(supabase: SupabaseClient, viewerId: string, before?: string | null) {
  const { data: f } = await supabase.from("follows").select("followee_id").eq("follower_id", viewerId);
  const authors = [viewerId, ...(f ?? []).map((x) => x.followee_id as string)];
  let q = supabase.from("posts").select(SELECT).in("author_id", authors).is("hidden_at", null)
    .order("created_at", { ascending: false }).limit(FEED_PAGE + 1);
  if (before) q = q.lt("created_at", before);
  const { data } = await q;
  const rows = (data ?? []) as unknown as Row[];
  return { posts: await withLikes(supabase, rows.slice(0, FEED_PAGE), viewerId), more: rows.length > FEED_PAGE, following: authors.length - 1 };
}

/** Publicaciones recientes de jugadores que aún no sigues, para descubrir (RF-126). */
export async function loadDiscover(supabase: SupabaseClient, viewerId: string, limit = 9): Promise<PostThumb[]> {
  const { data: f } = await supabase.from("follows").select("followee_id").eq("follower_id", viewerId);
  const skip = [viewerId, ...(f ?? []).map((x) => x.followee_id as string)];
  const { data } = await supabase.from("posts").select("id, photos:post_photos(position, thumb_path, alt)")
    .not("author_id", "in", `(${skip.join(",")})`).is("hidden_at", null)
    .order("created_at", { ascending: false }).limit(limit);
  return toThumbs(data);
}

function toThumbs(data: unknown): PostThumb[] {
  return ((data ?? []) as { id: string; photos: { position: number; thumb_path: string; alt: string | null }[] }[])
    .map((p) => {
      const first = [...p.photos].sort((a, b) => a.position - b.position)[0];
      return first ? { id: p.id, thumb: postImageUrl(first.thumb_path), count: p.photos.length, alt: first.alt } : null;
    })
    .filter((x): x is PostThumb => x !== null);
}

/** Cuadrícula del perfil (RF-120): todas sus publicaciones visibles y cuántas son. */
export async function loadPlayerPosts(supabase: SupabaseClient, authorId: string, limit = 60) {
  const { data, count } = await supabase.from("posts")
    .select("id, photos:post_photos(position, thumb_path, alt)", { count: "exact" })
    .eq("author_id", authorId).is("hidden_at", null)
    .order("created_at", { ascending: false }).limit(limit);
  return { thumbs: toThumbs(data), total: count ?? 0 };
}

export async function loadPost(supabase: SupabaseClient, id: string, viewerId: string | null): Promise<Post | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("posts").select(SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  return (await withLikes(supabase, [data as unknown as Row], viewerId))[0];
}

/** Comentarios en orden; las respuestas se agrupan bajo su comentario en la pantalla. */
export async function loadComments(supabase: SupabaseClient, postId: string): Promise<PostComment[]> {
  const { data } = await supabase.from("post_comments")
    .select("id, parent_id, body, created_at, deleted_at, author:profiles!post_comments_author_id_fkey(id, alias, avatar_url)")
    .eq("post_id", postId).order("created_at").limit(500);
  return ((data ?? []) as unknown as (Omit<PostComment, "deleted"> & { deleted_at: string | null })[])
    .map(({ deleted_at, ...c }) => ({ ...c, deleted: deleted_at !== null, body: deleted_at ? "" : c.body }));
}

/** Jugadores a los que puedes reenviar una publicación: los que sigues (RF-134). */
export async function loadShareTargets(supabase: SupabaseClient, viewerId: string) {
  const { data } = await supabase.from("follows")
    .select("p:profiles!follows_followee_id_fkey(id, alias, avatar_url)").eq("follower_id", viewerId);
  return ((data ?? []) as unknown as { p: { id: string; alias: string; avatar_url: string | null } }[])
    .map((x) => x.p).sort((a, b) => a.alias.localeCompare(b.alias, "es"));
}
