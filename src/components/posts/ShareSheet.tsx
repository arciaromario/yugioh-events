"use client";

import { Check, Link2, Send, Share2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { sharePost } from "@/app/(app)/publicaciones/actions";
import type { ActionState } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { Notice, buttonClass } from "@/components/ui";

export interface ShareTarget { id: string; alias: string; avatar_url: string | null }

/**
 * Reenviar (RF-134, RF-135): a jugadores que sigues, que reciben un aviso, o copiar el
 * enlace. No hay «repost»: la publicación sigue siendo de su autor.
 */
export function ShareSheet({ postId, targets, open, onClose }: {
  postId: string; targets: ShareTarget[]; open: boolean; onClose: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [state, setState] = useState<ActionState>();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/publicaciones/${postId}`;
  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const send = () => start(async () => {
    const r = await sharePost(postId, [...picked]);
    setState(r);
    if (!r?.error) setPicked(new Set());
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setState({ error: "No se pudo copiar. Mantén pulsado el enlace para copiarlo." });
    }
  };

  const close = () => { setState(undefined); onClose(); };

  return (
    <Sheet open={open} onClose={close} title="Reenviar">
      <div className="flex flex-col gap-4">
        {targets.length === 0 ? (
          <p className="text-sm text-mute">
            Solo puedes enviarla a jugadores que sigues. Busca a tus amigos en el{" "}
            <Link href="/ranking" className="font-semibold text-brand">Ranking</Link> y síguelos.
          </p>
        ) : (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-2 text-sm text-mute">Les llegará un aviso con la publicación.</legend>
            {targets.map((t) => {
              const on = picked.has(t.id);
              return (
                <label key={t.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-1 hover:bg-card">
                  <Avatar alias={t.alias} url={t.avatar_url} size={36} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{t.alias}</span>
                  <input type="checkbox" checked={on} onChange={() => toggle(t.id)} className="peer sr-only" />
                  <span aria-hidden className={`flex size-6 items-center justify-center rounded-full border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${on ? "border-brand-solid bg-brand-solid text-on-brand" : "border-mute"}`}>
                    {on && <Check className="size-4" />}
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}
        <Notice state={state} />
        {targets.length > 0 && (
          <button type="button" onClick={send} disabled={pending || picked.size === 0} className={buttonClass()}>
            <Send aria-hidden className="size-4" />
            {pending ? "Enviando…" : picked.size > 1 ? `Enviar a ${picked.size}` : "Enviar"}
          </button>
        )}
        <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
          <button type="button" onClick={copy} className={buttonClass("secondary")}>
            {copied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
            {copied ? "Copiado" : "Copiar enlace"}
          </button>
          {canNativeShare && (
            <button type="button" className={buttonClass("secondary")}
              onClick={() => navigator.share({ url }).catch(() => {})}>
              <Share2 aria-hidden className="size-4" /> Compartir…
            </button>
          )}
        </div>
        <p role="status" className="sr-only">{copied ? "Enlace copiado" : ""}</p>
      </div>
    </Sheet>
  );
}
