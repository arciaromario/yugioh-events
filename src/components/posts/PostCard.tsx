"use client";

import { Heart, MessageCircle, Send } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { loadLikers } from "@/app/(app)/jugadores/actions";
import { toggleLike } from "@/app/(app)/publicaciones/actions";
import { PeopleSheet } from "@/components/PeopleSheet";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { PlanBadge } from "@/components/PlanBadge";
import { Notice } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/datetime";
import type { Post } from "@/lib/posts";
import { PhotoCarousel } from "./PhotoCarousel";
import { ShareSheet, type ShareTarget } from "./ShareSheet";

/**
 * Una publicación (RF-125): autor, fotos, me gusta, comentarios, reenviar y el pie de
 * foto. En el inicio el pie se recorta y enlaza a la publicación; en su página, entero.
 */
export function PostCard({ post, shareTargets, full = false, headerAction }: {
  post: Post; shareTargets: ShareTarget[]; full?: boolean; headerAction?: React.ReactNode;
}) {
  const [like, setLike] = useState({ on: post.liked, n: post.likes_count });
  const [error, setError] = useState<string>();
  const [sharing, setSharing] = useState(false);
  const [likers, setLikers] = useState(false);
  const [, start] = useTransition();
  const link = `/publicaciones/${post.id}`;
  const profile = `/jugadores/${encodeURIComponent(post.author.alias)}`;

  const toggle = () => {
    const prev = like;
    setLike({ on: !prev.on, n: prev.n + (prev.on ? -1 : 1) }); // optimista
    setError(undefined);
    start(async () => {
      const r = await toggleLike(post.id);
      if (r.error) { setLike(prev); setError(r.error); }
      else setLike({ on: Boolean(r.liked), n: r.likes ?? prev.n });
    });
  };

  return (
    <article aria-labelledby={`p-${post.id}`} className="flex flex-col gap-2">
      <header className="flex items-center gap-3">
        <Link href={profile} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <Avatar alias={post.author.alias} url={post.author.avatar_url} size={36} />
          <span className="min-w-0">
            <span id={`p-${post.id}`} className="flex items-center gap-1 font-semibold"><span className="truncate">{post.author.alias}</span><PlanBadge badge={post.author.badge} /></span>
            <time dateTime={post.created_at} title={formatDateTime(post.created_at)} className="block text-xs text-mute">
              {formatRelative(post.created_at)}{post.edited_at && " · editada"}
            </time>
          </span>
        </Link>
        {/* «Seguir» solo si aún no le sigues; tras tocarlo se queda para poder deshacerlo. */}
        {!post.mine && !post.author_followed && <FollowButton playerId={post.author.id} alias={post.author.alias} following={false} />}
        {headerAction}
      </header>

      {post.hidden_at && (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
          El admin ocultó esta publicación tras una denuncia. Solo la ves tú.
        </p>
      )}

      <PhotoCarousel photos={post.photos} aspect={post.aspect} alias={post.author.alias}
        onDoubleTap={() => !like.on && toggle()} />

      <div className="-ml-2.5 flex items-center">
        <button type="button" onClick={toggle} aria-pressed={like.on}
          aria-label={like.on ? "Quitar me gusta" : "Me gusta"}
          className="flex size-11 items-center justify-center rounded-full hover:bg-card">
          <Heart aria-hidden className={`size-6 transition-transform motion-safe:active:scale-90 ${like.on ? "fill-current text-danger" : ""}`} />
        </button>
        <Link href={full ? "#comentar" : `${link}#comentarios`} aria-label="Comentar"
          className="flex size-11 items-center justify-center rounded-full hover:bg-card">
          <MessageCircle aria-hidden className="size-6" />
        </Link>
        <button type="button" onClick={() => setSharing(true)} aria-haspopup="dialog" aria-label="Reenviar"
          className="flex size-11 items-center justify-center rounded-full hover:bg-card">
          <Send aria-hidden className="size-6" />
        </button>
      </div>
      <Notice state={error ? { error } : undefined} />

      {like.n > 0 && (
        <button type="button" aria-haspopup="dialog" onClick={() => setLikers(true)}
          className="-my-2 inline-flex min-h-11 items-center self-start text-sm font-semibold tabular-nums hover:underline">
          {like.n === 1 ? "1 me gusta" : `${like.n} me gusta`}
        </button>
      )}
      {post.caption && (
        <p className={`text-sm whitespace-pre-line ${full ? "" : "line-clamp-3"}`}>
          <Link href={profile} className="font-semibold">{post.author.alias}</Link> {post.caption}
        </p>
      )}
      {!full && post.caption && post.caption.length > 140 && (
        <Link href={link} className="-mt-2 self-start text-sm text-mute">Ver más</Link>
      )}
      {!full && post.comments_count > 0 && (
        <Link href={`${link}#comentarios`} className="inline-flex min-h-11 items-center self-start text-sm text-mute -my-2">
          {post.comments_count === 1 ? "Ver el comentario" : `Ver los ${post.comments_count} comentarios`}
        </Link>
      )}

      <PeopleSheet open={likers} onClose={() => setLikers(false)} title="Me gusta"
        empty="Nadie que puedas ver le ha dado me gusta." load={() => loadLikers(post.id)} />
      <ShareSheet postId={post.id} targets={shareTargets} open={sharing} onClose={() => setSharing(false)} />
    </article>
  );
}
