"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updatePost } from "@/app/(app)/publicaciones/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { CAPTION_MAX } from "@/lib/posts";

export function EditPostForm({ id, caption: initial, commentsEnabled }: { id: string; caption: string; commentsEnabled: boolean }) {
  const router = useRouter();
  const [caption, setCaption] = useState(initial);
  const [comments, setComments] = useState(commentsEnabled);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await updatePost(id, caption, comments);
      if (r?.error) setError(r.error);
      else router.push(`/publicaciones/${id}`);
    });
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <label className="text-sm font-medium">
        Pie de foto
        <textarea className={`${inputClass} min-h-32`} value={caption} maxLength={CAPTION_MAX}
          onChange={(e) => setCaption(e.target.value)} disabled={pending} />
        <span className="mt-1 block text-right text-xs text-mute tabular-nums">{caption.length}/{CAPTION_MAX}</span>
      </label>
      <label className="flex min-h-12 items-center justify-between gap-4">
        <span>
          <span className="block font-medium">Permitir comentarios</span>
          <span className="block text-sm text-mute">Si los desactivas, los que ya hay se siguen viendo.</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={comments} disabled={pending}
          onChange={(e) => setComments(e.target.checked)} />
      </label>
      <Notice state={error ? { error } : undefined} />
      <button type="submit" disabled={pending} className={buttonClass()}>
        <Save aria-hidden className="size-4" /> {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
