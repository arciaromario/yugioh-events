"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setPostLink, updatePost } from "@/app/(app)/publicaciones/actions";
import { LinkSelect, parseLink, type LinkOptions } from "@/components/posts/LinkSelect";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { CAPTION_MAX } from "@/lib/posts";

export function EditPostForm({ id, caption: initial, commentsEnabled, link: initialLink, linkOptions }: {
  id: string; caption: string; commentsEnabled: boolean; link: string; linkOptions: LinkOptions;
}) {
  const router = useRouter();
  const [caption, setCaption] = useState(initial);
  const [comments, setComments] = useState(commentsEnabled);
  const [link, setLink] = useState(initialLink);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      let r = await updatePost(id, caption, comments);
      if (!r?.error && link !== initialLink) {
        const { tournamentId, recipeId } = parseLink(link);
        r = await setPostLink(id, tournamentId, recipeId);
      }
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
      <LinkSelect options={linkOptions} value={link} onChange={setLink} disabled={pending} />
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
