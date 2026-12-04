"use client";

import { Flag, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePost, reportContent } from "@/app/(app)/publicaciones/actions";
import type { ActionState } from "@/app/actions";
import { Sheet } from "@/components/Sheet";
import { Notice, buttonClass } from "@/components/ui";

export const REPORT_REASONS = [
  { key: "spam", label: "Spam o publicidad" },
  { key: "ofensivo", label: "Ofensivo o acoso" },
  { key: "inapropiado", label: "Contenido inapropiado" },
  { key: "otro", label: "Otro motivo" },
] as const;

/** Menú «…» de la publicación: editar y borrar (autor) o denunciar (los demás). */
export function PostMenu({ postId, isAuthor }: { postId: string; isAuthor: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<"menu" | "delete" | "report" | null>(null);
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const close = () => { setOpen(null); setState(undefined); };

  const remove = () => start(async () => {
    const r = await deletePost(postId);
    if (r?.error) setState(r);
    else router.replace("/publicaciones");
  });

  return (
    <>
      <button type="button" onClick={() => setOpen("menu")} aria-haspopup="dialog" aria-label="Opciones de la publicación"
        className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-card">
        <MoreHorizontal aria-hidden className="size-6" />
      </button>

      <Sheet open={open === "menu"} onClose={close} title="Publicación">
        <div className="flex flex-col gap-2">
          {isAuthor ? (
            <>
              <Link href={`/publicaciones/${postId}/editar`} className={buttonClass("secondary")}>
                <Pencil aria-hidden className="size-4" /> Editar pie y comentarios
              </Link>
              <button type="button" onClick={() => setOpen("delete")} className={buttonClass("danger-outline")}>
                <Trash2 aria-hidden className="size-4" /> Borrar publicación
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setOpen("report")} className={buttonClass("danger-outline")}>
              <Flag aria-hidden className="size-4" /> Denunciar
            </button>
          )}
        </div>
      </Sheet>

      <Sheet open={open === "delete"} onClose={close} title="¿Borrar la publicación?">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-mute">Se borran las fotos, los me gusta y los comentarios. No se puede deshacer.</p>
          <Notice state={state} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={close} disabled={pending} className={buttonClass("secondary")}>Cancelar</button>
            <button type="button" onClick={remove} disabled={pending} className={buttonClass("danger")}>
              <Trash2 aria-hidden className="size-4" /> {pending ? "Borrando…" : "Borrar"}
            </button>
          </div>
        </div>
      </Sheet>

      <ReportSheet open={open === "report"} onClose={close} postId={postId} commentId={null} />
    </>
  );
}

/** Denunciar una publicación o un comentario (RF-137). Solo lo ve el admin. */
export function ReportSheet({ open, onClose, postId, commentId }: {
  open: boolean; onClose: () => void; postId: string; commentId: string | null;
}) {
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const send = (reason: string) => start(async () => setState(await reportContent(postId, commentId, reason)));
  const close = () => { setState(undefined); onClose(); };

  return (
    <Sheet open={open} onClose={close} title={commentId ? "Denunciar comentario" : "Denunciar publicación"}>
      {state?.ok ? (
        <div className="flex flex-col gap-4">
          <Notice state={state} />
          <button type="button" onClick={close} className={buttonClass("secondary")}>Cerrar</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="mb-2 text-sm text-mute">¿Por qué? El admin lo revisará; el autor no sabrá quién lo denunció.</p>
          {REPORT_REASONS.map((r) => (
            <button key={r.key} type="button" disabled={pending} onClick={() => send(r.key)}
              className={`${buttonClass("secondary")} justify-start text-ink`}>
              {r.label}
            </button>
          ))}
          <Notice state={state} />
        </div>
      )}
    </Sheet>
  );
}
