"use client";

import { Heart, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { loadFeedPage, toggleLike } from "@/app/(app)/publicaciones/actions";
import { Avatar } from "@/components/Avatar";
import { Mentions } from "@/components/Mentions";
import { formatRelative } from "@/lib/datetime";
import { postImageUrl, type Post } from "@/lib/posts";

/**
 * Modo reels (RF-140): una publicación por pantalla; se pasa a la siguiente deslizando
 * hacia arriba (scroll-snap) y entre sus fotos, hacia los lados. Las fotos se ven enteras
 * sobre fondo negro, como en cualquier visor de fotos. Carga más al acercarse al final.
 */
export function Reels({ initial, more: initialMore }: { initial: Post[]; more: boolean }) {
  const [posts, setPosts] = useState(initial);
  const [more, setMore] = useState(initialMore);
  const [loading, setLoading] = useState(false);
  const page = useRef(1);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (loading || !more) return;
    setLoading(true);
    const next = await loadFeedPage(page.current + 1);
    setLoading(false);
    if (!next) { setMore(false); return; }
    page.current += 1;
    setPosts((prev) => {
      const seen = new Set(prev.map((p) => p.id));
      return [...prev, ...next.posts.filter((p) => !seen.has(p.id))];
    });
    setMore(next.more);
  }, [loading, more]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) void loadMore(); }, { rootMargin: "200% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <Link href="/publicaciones" aria-label="Salir de pantalla completa"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10 flex size-11 items-center justify-center rounded-full bg-black/50 backdrop-blur focus-visible:outline-2 focus-visible:outline-white">
        <X aria-hidden className="size-6" />
      </Link>
      <div className="h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {posts.map((p) => <Reel key={p.id} post={p} />)}
        <div ref={sentinel} className="flex h-dvh snap-start items-center justify-center px-6 text-center text-sm text-white/80">
          {more ? "Cargando…" : (
            <span className="flex flex-col items-center gap-3">
              Ya lo has visto todo.
              <Link href="/publicaciones" className="inline-flex min-h-11 items-center rounded-full border border-white/40 px-4 font-semibold">
                Volver a Publicaciones
              </Link>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Reel({ post }: { post: Post }) {
  const [like, setLike] = useState({ on: post.liked, n: post.likes_count });
  const [index, setIndex] = useState(0);
  const [, start] = useTransition();
  const many = post.photos.length > 1;
  const profile = `/jugadores/${encodeURIComponent(post.author.alias)}`;

  const toggle = () => {
    const prev = like;
    setLike({ on: !prev.on, n: prev.n + (prev.on ? -1 : 1) });
    start(async () => {
      const r = await toggleLike(post.id);
      if (r.error) setLike(prev);
      else setLike({ on: Boolean(r.liked), n: r.likes ?? prev.n });
    });
  };

  return (
    <article aria-label={`Publicación de ${post.author.alias}`} className="relative h-dvh snap-start snap-always">
      <div
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onDoubleClick={() => !like.on && toggle()}
        className="flex h-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {post.photos.map((ph, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={ph.position} src={postImageUrl(ph.path)} width={ph.width} height={ph.height}
            alt={ph.alt || (many ? `Foto ${i + 1} de ${post.photos.length} de ${post.author.alias}` : `Foto de ${post.author.alias}`)}
            loading="lazy" draggable={false} className="h-full w-full shrink-0 snap-center object-contain" />
        ))}
      </div>
      {many && (
        <span aria-hidden className="absolute top-[max(1rem,env(safe-area-inset-top))] right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums">
          {index + 1}/{post.photos.length}
        </span>
      )}

      {/* Degradado para que el texto se lea sobre cualquier foto. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/85 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0 flex-1">
          <Link href={profile} className="flex min-h-11 items-center gap-2 font-semibold">
            <Avatar alias={post.author.alias} url={post.author.avatar_url} size={32} />
            <span className="truncate">{post.author.alias}</span>
            <span className="text-xs font-normal text-white/80">· {formatRelative(post.created_at)}</span>
          </Link>
          {post.caption && (
            <p className="line-clamp-3 text-sm whitespace-pre-line [&_a]:text-white [&_a]:underline">
              <Mentions text={post.caption} />
            </p>
          )}
        </div>
        <div className="flex flex-col items-center">
          <button type="button" onClick={toggle} aria-pressed={like.on} aria-label={like.on ? "Quitar me gusta" : "Me gusta"}
            className="flex size-12 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white">
            <Heart aria-hidden className={`size-7 ${like.on ? "fill-current text-danger" : ""}`} />
          </button>
          <span className="text-xs font-semibold tabular-nums">{like.n}</span>
          <Link href={`/publicaciones/${post.id}#comentarios`} aria-label={`Comentarios (${post.comments_count})`}
            className="mt-2 flex size-12 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white">
            <MessageCircle aria-hidden className="size-7" />
          </Link>
          <span className="text-xs font-semibold tabular-nums">{post.comments_count}</span>
        </div>
      </div>
    </article>
  );
}
