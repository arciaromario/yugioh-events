"use client";

import { Flag, Heart, MessageCircleOff, Reply, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { addComment, deleteComment, toggleCommentLike } from "@/app/(app)/publicaciones/actions";
import { Mentions } from "@/components/Mentions";
import { Avatar } from "@/components/Avatar";
import { PlanBadge } from "@/components/PlanBadge";
import { Notice, inputClass } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/datetime";
import { COMMENT_MAX, type PostComment } from "@/lib/posts";
import { ReportSheet } from "./PostMenu";

/**
 * Comentarios (RF-130, RF-131): un nivel de respuestas. Responder a una respuesta la
 * cuelga del mismo comentario. Borran el autor del comentario, el de la publicación y el admin.
 */
export function Comments({ postId, comments, viewerId, canModerate, open }: {
  postId: string; comments: PostComment[]; viewerId: string | null; canModerate: boolean; open: boolean;
}) {
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const roots = comments.filter((c) => !c.parent_id);
  const replies = (id: string) => comments.filter((c) => c.parent_id === id);
  const live = comments.filter((c) => !c.deleted).length;

  const reply = (c: PostComment) => {
    setReplyTo(c);
    input.current?.focus();
  };

  return (
    <section id="comentarios" aria-labelledby="comentarios-titulo" className="flex scroll-mt-20 flex-col gap-4 border-t border-line pt-6">
      <h2 id="comentarios-titulo" className="font-display text-xl font-bold tracking-tight">
        Comentarios {live > 0 && <span className="text-base font-normal text-mute tabular-nums">{live}</span>}
      </h2>

      {roots.length === 0 && open && <p className="text-sm text-mute">Nadie ha comentado todavía. Escribe el primero.</p>}

      {roots.length > 0 && (
        <ul className="flex flex-col gap-4">
          {roots.map((c) => (
            <li key={c.id} className="flex flex-col gap-3">
              <CommentRow c={c} postId={postId} viewerId={viewerId} canModerate={canModerate}
                onReply={open ? () => reply(c) : undefined} onReport={() => setReporting(c.id)} />
              {replies(c.id).length > 0 && (
                <ul className="ml-11 flex flex-col gap-3">
                  {replies(c.id).map((r) => (
                    <li key={r.id}>
                      <CommentRow c={r} postId={postId} viewerId={viewerId} canModerate={canModerate} small
                        onReply={open ? () => reply(c) : undefined} onReport={() => setReporting(r.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <CommentForm postId={postId} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} input={input} />
      ) : (
        <p className="flex items-center gap-2 text-sm text-mute">
          <MessageCircleOff aria-hidden className="size-4" /> El autor desactivó los comentarios.
        </p>
      )}

      <ReportSheet open={reporting !== null} onClose={() => setReporting(null)} postId={postId} commentId={reporting} />
    </section>
  );
}

function CommentRow({ c, postId, viewerId, canModerate, small, onReply, onReport }: {
  c: PostComment; postId: string; viewerId: string | null; canModerate: boolean; small?: boolean;
  onReply?: () => void; onReport: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [like, setLike] = useState({ on: c.liked, n: c.likes_count });
  const mine = c.author.id === viewerId;

  // Me gusta del comentario (RF-132), optimista como el de la publicación.
  const toggle = () => {
    const prev = like;
    setLike({ on: !prev.on, n: prev.n + (prev.on ? -1 : 1) });
    setError(undefined);
    start(async () => {
      const r = await toggleCommentLike(c.id);
      if (r.error) { setLike(prev); setError(r.error); }
      else setLike({ on: Boolean(r.liked), n: r.likes ?? prev.n });
    });
  };

  if (c.deleted) {
    return <p id={`c-${c.id}`} className="text-sm text-mute italic">Comentario eliminado.</p>;
  }

  const remove = () => start(async () => {
    const r = await deleteComment(postId, c.id);
    if (r?.error) setError(r.error);
  });

  const profile = `/jugadores/${encodeURIComponent(c.author.alias)}`;
  return (
    <div id={`c-${c.id}`} className={`flex scroll-mt-20 gap-3 target:rounded-lg target:bg-brand-solid/10 ${pending ? "opacity-50" : ""}`}>
      <Link href={profile} className="shrink-0" aria-hidden tabIndex={-1}>
        <Avatar alias={c.author.alias} url={c.author.avatar_url} size={small ? 28 : 32} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm whitespace-pre-line break-words">
          <Link href={profile} className="font-semibold">{c.author.alias}</Link>{c.author.badge && <> <PlanBadge badge={c.author.badge} /></>} <Mentions text={c.body} />
        </p>
        <div className="-ml-2 flex flex-wrap items-center text-xs text-mute">
          <time dateTime={c.created_at} title={formatDateTime(c.created_at)} className="px-2">{formatRelative(c.created_at)}</time>
          {onReply && (
            <button type="button" onClick={onReply} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-ink">
              <Reply aria-hidden className="size-3.5" /> Responder<span className="sr-only"> a {c.author.alias}</span>
            </button>
          )}
          {(mine || canModerate) && (
            <button type="button" onClick={remove} disabled={pending} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-danger">
              <Trash2 aria-hidden className="size-3.5" /> Borrar<span className="sr-only"> el comentario de {c.author.alias}</span>
            </button>
          )}
          {!mine && viewerId && (
            <button type="button" onClick={onReport} aria-haspopup="dialog" className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-danger">
              <Flag aria-hidden className="size-3.5" /> Denunciar<span className="sr-only"> el comentario de {c.author.alias}</span>
            </button>
          )}
        </div>
        <Notice state={error ? { error } : undefined} />
      </div>
      {viewerId && (
        <button type="button" onClick={toggle} aria-pressed={like.on}
          aria-label={`${like.on ? "Quitar me gusta" : "Me gusta"} al comentario de ${c.author.alias}${like.n ? ` (${like.n})` : ""}`}
          className="-mr-2 -mt-2 flex min-h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full text-mute hover:text-ink">
          <Heart aria-hidden className={`size-4 ${like.on ? "fill-current text-danger" : ""}`} />
          {like.n > 0 && <span aria-hidden className="text-xs tabular-nums">{like.n}</span>}
        </button>
      )}
    </div>
  );
}

function CommentForm({ postId, replyTo, onCancelReply, input }: {
  postId: string; replyTo: PostComment | null; onCancelReply: () => void; input: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setError(undefined);
    start(async () => {
      const r = await addComment(postId, body, replyTo?.parent_id ?? replyTo?.id ?? null);
      if (r?.error) setError(r.error);
      else { setBody(""); onCancelReply(); }
    });
  };

  return (
    <form id="comentar" onSubmit={send} className="flex scroll-mt-20 flex-col gap-2">
      {replyTo && (
        <p className="flex items-center justify-between gap-2 rounded-lg bg-card py-1 pr-1 pl-3 text-sm">
          <span>Respondiendo a <span className="font-semibold">{replyTo.author.alias}</span></span>
          <button type="button" onClick={onCancelReply} aria-label="No responder"
            className="flex size-9 items-center justify-center rounded-full hover:bg-bg">
            <X aria-hidden className="size-4" />
          </button>
        </p>
      )}
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{replyTo ? `Respuesta a ${replyTo.author.alias}` : "Comentario"}</span>
          <textarea ref={input} className={`${inputClass} !mt-0 min-h-12 resize-none`} rows={1} value={body}
            maxLength={COMMENT_MAX} placeholder={replyTo ? "Escribe tu respuesta…" : "Añade un comentario…"}
            onChange={(e) => setBody(e.target.value)} disabled={pending}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(e); }} />
        </label>
        <button type="submit" disabled={pending || !body.trim()} aria-label="Enviar comentario"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-solid text-on-brand hover:bg-brand-solid/90 disabled:opacity-50">
          <Send aria-hidden className="size-5" />
        </button>
      </div>
      {body.length > COMMENT_MAX - 50 && (
        <p className="text-right text-xs text-mute tabular-nums">{body.length}/{COMMENT_MAX}</p>
      )}
      <Notice state={error ? { error } : undefined} />
    </form>
  );
}
