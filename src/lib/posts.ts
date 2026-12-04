import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBadges, type PlanColor } from "./plans";

/**
 * Publicaciones de fotos (RF-115 a RF-139, docs/extension-red-social.html). Las fotos
 * viven en el bucket público «posts»: <autor>/<publicación>/<n>.webp y <n>-t.webp.
 */
export const MAX_PHOTOS = 10;
export const CAPTION_MAX = 2200;
export const COMMENT_MAX = 500;
export const FEED_PAGE = 10;

/** Cuadrado, vertical 4:5 u original (la proporción de la primera foto, RF-117). */
export type PostAspect = "square" | "portrait" | "original";
/** Proporción ancho / alto de los formatos fijos. */
export const ASPECT_RATIO: Record<Exclude<PostAspect, "original">, number> = { square: 1, portrait: 4 / 5 };
/** Lo más vertical (4:5) y lo más apaisado (1,91:1) que admite el formato original. */
export const ORIGINAL_MIN = 4 / 5;
export const ORIGINAL_MAX = 1.91;
export const clampRatio = (r: number) => Math.min(ORIGINAL_MAX, Math.max(ORIGINAL_MIN, r));

/** Proporción con la que se muestra una publicación: en «original», la de su primera foto. */
export function postRatio(aspect: PostAspect, photos: { width: number; height: number }[]): number {
  if (aspect !== "original") return ASPECT_RATIO[aspect];
  const first = photos[0];
  return first && first.height > 0 ? clampRatio(first.width / first.height) : 1;
}

export interface PostPhoto {
  position: number;
  path: string;
  thumb_path: string;
  width: number;
  height: number;
  alt: string | null;
}

/** Autor con la verificación de su plan, si tiene uno de pago (RF-152). */
export interface PostAuthor { id: string; alias: string; avatar_url: string | null; badge?: { name: string; color: PlanColor } }

export interface Post {
  id: string;
  author: PostAuthor;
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
  /** Quien mira sigue al autor (para el «Seguir» de la cabecera, RF-122). */
  author_followed: boolean;
  /** Quien mira es el autor. */
  mine: boolean;
}

export interface PostComment {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  deleted: boolean;
  author: PostAuthor;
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

type Row = Omit<Post, "liked" | "author_followed" | "mine">;

async function withLikes(supabase: SupabaseClient, rows: Row[], viewerId: string | null): Promise<Post[]> {
  const ids = rows.map((r) => r.id);
  const authors = [...new Set(rows.map((r) => r.author.id))];
  const liked = new Set<string>();
  const [likes, badges, follows] = await Promise.all([
    viewerId && ids.length
      ? supabase.from("post_likes").select("post_id").eq("user_id", viewerId).in("post_id", ids).then((r) => r.data)
      : null,
    loadBadges(supabase, authors),
    viewerId && authors.length
      ? supabase.from("follows").select("followee_id").eq("follower_id", viewerId).in("followee_id", authors).then((r) => r.data)
      : null,
  ]);
  for (const l of likes ?? []) liked.add(l.post_id as string);
  const followed = new Set((follows ?? []).map((f) => f.followee_id as string));
  return rows.map((r) => ({
    ...r,
    author: { ...r.author, badge: badges.get(r.author.id) },
    photos: [...r.photos].sort((a, b) => a.position - b.position),
    liked: liked.has(r.id),
    author_followed: followed.has(r.author.id),
    mine: r.author.id === viewerId,
  }));
}

export type FeedPost = Post & { followed: boolean };

/**
 * Inicio de Publicaciones (RF-124, RF-126): las de todos. Primero las tuyas y las de
 * quien sigues, luego las de los demás; en cada grupo, de la más nueva a la más antigua.
 * `page` empieza en 1. `prevFollowed` dice si la última de la página anterior era de
 * alguien que sigues, para saber dónde empieza el bloque de «los demás».
 */
export async function loadFeed(supabase: SupabaseClient, viewerId: string, page = 1) {
  const offset = (page - 1) * FEED_PAGE;
  const from = Math.max(0, offset - 1);
  const [{ data: ids }, { count: following }] = await Promise.all([
    supabase.rpc("feed_post_ids", { p_limit: offset - from + FEED_PAGE + 1, p_offset: from }),
    supabase.from("follows").select("followee_id", { count: "exact", head: true }).eq("follower_id", viewerId),
  ]);
  const list = (ids ?? []) as { id: string; followed: boolean }[];
  const prevFollowed = offset > 0 ? (list[0]?.followed ?? true) : true;
  const pageIds = list.slice(offset - from, offset - from + FEED_PAGE);
  const followedById = new Map(pageIds.map((x) => [x.id, x.followed]));
  let rows: Row[] = [];
  if (pageIds.length) {
    const { data } = await supabase.from("posts").select(SELECT).in("id", pageIds.map((x) => x.id));
    const byId = new Map(((data ?? []) as unknown as Row[]).map((r) => [r.id, r]));
    rows = pageIds.map((x) => byId.get(x.id)).filter((r): r is Row => !!r);
  }
  const posts: FeedPost[] = (await withLikes(supabase, rows, viewerId))
    .map((p) => ({ ...p, followed: followedById.get(p.id) ?? false }));
  return { posts, more: list.length > offset - from + FEED_PAGE, following: following ?? 0, prevFollowed };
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
  const rows = (data ?? []) as unknown as (Omit<PostComment, "deleted"> & { deleted_at: string | null })[];
  const badges = await loadBadges(supabase, rows.map((c) => c.author.id));
  return rows.map(({ deleted_at, ...c }) => ({
    ...c, author: { ...c.author, badge: badges.get(c.author.id) }, deleted: deleted_at !== null, body: deleted_at ? "" : c.body,
  }));
}

/** Jugadores a los que puedes reenviar una publicación: los que sigues (RF-134). */
export async function loadShareTargets(supabase: SupabaseClient, viewerId: string) {
  const { data } = await supabase.from("follows")
    .select("p:profiles!follows_followee_id_fkey(id, alias, avatar_url)").eq("follower_id", viewerId);
  return ((data ?? []) as unknown as { p: { id: string; alias: string; avatar_url: string | null } }[])
    .map((x) => x.p).sort((a, b) => a.alias.localeCompare(b.alias, "es"));
}

/** A quién seguir (RF-126): con quien más has jugado y, después, los mejores del ranking. */
export interface Suggestion { id: string; alias: string; avatar_url: string | null; games: number; elo_rank: number }

export async function loadSuggestions(supabase: SupabaseClient, limit = 8): Promise<Suggestion[]> {
  const { data } = await supabase.rpc("suggested_follows", { p_limit: limit });
  return (data ?? []) as Suggestion[];
}
