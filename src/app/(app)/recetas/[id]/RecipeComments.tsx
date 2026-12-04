"use client";

import { Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/Avatar";
import { Mentions } from "@/components/Mentions";
import { Notice, inputClass } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/datetime";
import { COMMENT_MAX } from "@/lib/posts";
import { addRecipeComment, deleteRecipeComment } from "../actions";

export interface RecipeComment {
  id: string;
  body: string;
  created_at: string;
  author: { id: string; alias: string; avatar_url: string | null };
}

/**
 * Comentarios de una receta (RF-91) para preguntar o sugerir cambios. Sin respuestas
 * anidadas: se menciona con @alias. Borran su autor, el de la receta y el Admin.
 */
export function RecipeComments({ recipeId, comments, viewerId, canModerate, open }: {
  recipeId: string; comments: RecipeComment[]; viewerId: string | null; canModerate: boolean; open: boolean;
}) {
  return (
    <section id="comentarios" aria-labelledby="sec-comentarios" className="flex scroll-mt-20 flex-col gap-4 border-t border-line pt-5">
      <h2 id="sec-comentarios" className="font-display text-lg font-bold">
        Comentarios {comments.length > 0 && <span className="text-base font-normal text-mute tabular-nums">{comments.length}</span>}
      </h2>
      {comments.length === 0 && open && (
        <p className="text-sm text-mute">¿Dudas con alguna carta o una idea para mejorarla? Escribe el primer comentario.</p>
      )}
      {comments.length > 0 && (
        <ul className="flex flex-col gap-4">
          {comments.map((c) => (
            <li key={c.id}>
              <Row c={c} recipeId={recipeId} canDelete={c.author.id === viewerId || canModerate} />
            </li>
          ))}
        </ul>
      )}
      {open && <Form recipeId={recipeId} />}
    </section>
  );
}

function Row({ c, recipeId, canDelete }: { c: RecipeComment; recipeId: string; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const profile = `/jugadores/${encodeURIComponent(c.author.alias)}`;
  const remove = () => start(async () => {
    const r = await deleteRecipeComment(recipeId, c.id);
    if (r?.error) setError(r.error);
  });
  return (
    <div id={`rc-${c.id}`} className={`flex scroll-mt-20 gap-3 target:rounded-lg target:bg-brand-solid/10 ${pending ? "opacity-50" : ""}`}>
      <Link href={profile} className="shrink-0" aria-hidden tabIndex={-1}>
        <Avatar alias={c.author.alias} url={c.author.avatar_url} size={32} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm whitespace-pre-line break-words">
          <Link href={profile} className="font-semibold">{c.author.alias}</Link> <Mentions text={c.body} />
        </p>
        <div className="-ml-2 flex flex-wrap items-center text-xs text-mute">
          <time dateTime={c.created_at} title={formatDateTime(c.created_at)} className="px-2">{formatRelative(c.created_at)}</time>
          {canDelete && (
            <button type="button" onClick={remove} disabled={pending} className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-danger">
              <Trash2 aria-hidden className="size-3.5" /> Borrar<span className="sr-only"> el comentario de {c.author.alias}</span>
            </button>
          )}
        </div>
        <Notice state={error ? { error } : undefined} />
      </div>
    </div>
  );
}

function Form({ recipeId }: { recipeId: string }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setError(undefined);
    start(async () => {
      const r = await addRecipeComment(recipeId, body);
      if (r?.error) setError(r.error);
      else setBody("");
    });
  };
  return (
    <form onSubmit={send} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Comentario</span>
          <textarea className={`${inputClass} !mt-0 min-h-12 resize-none`} rows={1} value={body} maxLength={COMMENT_MAX}
            placeholder="Pregunta o sugiere un cambio…" onChange={(e) => setBody(e.target.value)} disabled={pending}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(e); }} />
        </label>
        <button type="submit" disabled={pending || !body.trim()} aria-label="Enviar comentario"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-solid text-on-brand hover:bg-brand-solid/90 disabled:opacity-50">
          <Send aria-hidden className="size-5" />
        </button>
      </div>
      {body.length > COMMENT_MAX - 50 && <p className="text-right text-xs text-mute tabular-nums">{body.length}/{COMMENT_MAX}</p>}
      <Notice state={error ? { error } : undefined} />
    </form>
  );
}
