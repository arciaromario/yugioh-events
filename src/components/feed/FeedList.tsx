"use client";

import { ArrowUp, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { countNewPosts, loadFeedPage } from "@/app/(app)/publicaciones/actions";
import { PostCard } from "@/components/posts/PostCard";
import type { ShareTarget } from "@/components/posts/ShareSheet";
import { buttonClass } from "@/components/ui";
import type { FeedPost } from "@/lib/posts";

/** Cada cuánto se mira si hay publicaciones nuevas mientras la pantalla está a la vista. */
const POLL_MS = 60_000;

/**
 * Lista del feed (RF-124): carga la página siguiente al acercarse al final (y con «Cargar
 * más» para quien navega con teclado), separa lo de quien sigues de «Más publicaciones» y
 * avisa cuando otros publican algo nuevo desde que abriste la pantalla.
 */
export function FeedList({ initial, targets, since }: {
  initial: { posts: FeedPost[]; more: boolean; following: number };
  targets: ShareTarget[];
  /** Cuándo se pidió la primera página: lo publicado después cuenta como nuevo. */
  since: string;
}) {
  const router = useRouter();
  const [posts, setPosts] = useState(initial.posts);
  const [more, setMore] = useState(initial.more);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState(0);
  const page = useRef(1);
  const reset = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // La app refresca la pantalla sola (tiempo real). Si solo hay una página cargada, o si
  // se pidió ver lo nuevo, se toma la lista recién llegada; si no, no se pierde lo cargado.
  useEffect(() => {
    if (!reset.current && page.current > 1) return;
    reset.current = false;
    page.current = 1;
    setPosts(initial.posts);
    setMore(initial.more);
    setFailed(false);
    setFresh(0);
  }, [initial]);

  const loadMore = useCallback(async () => {
    if (loading || !more) return;
    setLoading(true);
    setFailed(false);
    try {
      const r = await loadFeedPage(page.current + 1);
      if (!r) throw new Error();
      page.current += 1;
      // Sin repetidas: si alguien publica entre páginas, la lista se desplaza un puesto.
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...r.posts.filter((p) => !seen.has(p.id))];
      });
      setMore(r.more);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [loading, more]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || failed) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && loadMore(), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, more, failed]);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const n = await countNewPosts(since).catch(() => 0);
      if (alive) setFresh(n);
    };
    const id = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => { alive = false; clearInterval(id); document.removeEventListener("visibilitychange", check); };
  }, [since]);

  const showNew = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    reset.current = true;
    router.refresh(); // trae la primera página y un `since` nuevo
  };

  return (
    <>
      {fresh > 0 && (
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(4.25rem+env(safe-area-inset-top))] z-20 flex justify-center">
          <button type="button" onClick={showNew}
            className={`${buttonClass("primary")} pointer-events-auto min-h-11 rounded-full px-4 text-sm shadow-lg ring-2 ring-bg`}>
            <ArrowUp aria-hidden className="size-4" />
            {fresh === 1 ? "1 publicación nueva" : `${fresh} publicaciones nuevas`}
          </button>
        </div>
      )}

      {posts.map((p, i) => {
        const startsOthers = !p.followed && (i === 0 ? false : posts[i - 1].followed) && initial.following > 0;
        return (
          <Fragment key={p.id}>
            {startsOthers && (
              <div className="flex flex-col gap-1 border-t border-line pt-6">
                <h2 className="font-display text-xl font-bold tracking-tight">Más publicaciones</h2>
                <p className="text-sm text-mute">De jugadores que aún no sigues.</p>
              </div>
            )}
            <PostCard post={p} shareTargets={targets} />
          </Fragment>
        );
      })}

      <div ref={sentinel} aria-hidden />
      {more && (
        <button type="button" onClick={loadMore} disabled={loading} className={`${buttonClass("secondary")} self-center`}>
          <ChevronDown aria-hidden className="size-4" />
          {loading ? "Cargando…" : failed ? "No se pudo cargar. Reintentar" : "Cargar más"}
        </button>
      )}
      {!more && posts.length > 0 && <p className="text-center text-sm text-mute">Ya lo has visto todo.</p>}
    </>
  );
}
