"use client";

import { ArrowLeft, ArrowRight, Image as ImageIcon, ImagePlus, RectangleVertical, Send, Square, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPost, type NewPhoto } from "@/app/(app)/publicaciones/actions";
import { ImageDropzone } from "@/components/ImageDropzone";
import { LinkSelect, parseLink, type LinkOptions } from "@/components/posts/LinkSelect";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { cropToBlob, decodeImage, uploadMessage } from "@/lib/image";
import { ASPECT_RATIO, CAPTION_MAX, clampRatio, type PostAspect } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";

const WIDTH = 1080;          // ancho de la foto publicada
const THUMB = 360;           // miniatura cuadrada para la cuadrícula del perfil
const MAX_BYTES = 1_900_000; // el bucket admite 2 MB
const THUMB_BYTES = 250_000;
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

interface Picked { key: string; file: File; preview: string; alt: string }

/**
 * Elegir fotos, ordenarlas, elegir el formato y escribir el pie. Al publicar, cada foto
 * se recorta y se reduce en el móvil (1080 px y una miniatura de 360 px) y se sube a
 * Storage; después se crea la publicación. Si algo falla, se borra lo subido.
 */
export function Composer({ userId, maxPhotos, linkOptions }: { userId: string; maxPhotos: number; linkOptions: LinkOptions }) {
  const router = useRouter();
  const ids = useId();
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [aspect, setAspect] = useState<PostAspect>("square");
  const [caption, setCaption] = useState("");
  const [comments, setComments] = useState(true);
  const [link, setLink] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  // Proporción real de la primera foto, para el formato original (RF-117).
  const [firstRatio, setFirstRatio] = useState<number | null>(null);
  const firstPreview = photos[0]?.preview;
  useEffect(() => {
    if (!firstPreview) { setFirstRatio(null); return; }
    const img = new Image();
    img.onload = () => setFirstRatio(img.naturalWidth / img.naturalHeight);
    img.src = firstPreview;
  }, [firstPreview]);
  const ratio = aspect === "original" ? clampRatio(firstRatio ?? 1) : ASPECT_RATIO[aspect];

  // Libera las vistas previas al salir.
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Al elegir varias a la vez, `add` se llama seguido: el recuento va en una ref.
  const count = useRef(0);
  count.current = photos.length;
  async function add(file: File) {
    if (count.current >= maxPhotos) throw new Error(`Tu plan admite hasta ${maxPhotos} fotos por publicación; sobran las demás.`);
    count.current += 1;
    setError(undefined);
    setPhotos((list) => [...list, { key: crypto.randomUUID(), file, preview: URL.createObjectURL(file), alt: "" }]);
  }

  const remove = (key: string) => setPhotos((list) => {
    const p = list.find((x) => x.key === key);
    if (p) URL.revokeObjectURL(p.preview);
    return list.filter((x) => x.key !== key);
  });
  const move = (i: number, d: -1 | 1) => setPhotos((list) => {
    const n = [...list];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });
  const setAlt = (key: string, alt: string) => setPhotos((list) => list.map((x) => (x.key === key ? { ...x, alt } : x)));

  async function publish() {
    if (!photos.length) return;
    setError(undefined);
    const postId = crypto.randomUUID();
    const supabase = createClient();
    const uploaded: string[] = [];
    try {
      const out: NewPhoto[] = [];
      let target = aspect === "original" ? 0 : ASPECT_RATIO[aspect];
      for (const [i, p] of photos.entries()) {
        setProgress(photos.length > 1 ? `Subiendo foto ${i + 1} de ${photos.length}…` : "Subiendo la foto…");
        const img = await decodeImage(p.file);
        let main, thumb;
        try {
          // En «original» manda la primera foto; las demás se recortan a su proporción.
          if (!target) target = clampRatio(img.width / img.height);
          main = await cropToBlob(img, target, WIDTH, MAX_BYTES);
          thumb = await cropToBlob(img, 1, THUMB, THUMB_BYTES);
        } finally {
          img.close();
        }
        const base = `${userId}/${postId}/${i}`;
        for (const [path, blob] of [[base, main.blob], [`${base}-t`, thumb.blob]] as const) {
          const { error: e } = await supabase.storage.from("posts")
            .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
          if (e) throw new Error(uploadMessage(e));
          uploaded.push(path);
        }
        out.push({ path: base, thumb_path: `${base}-t`, width: main.width, height: main.height, alt: p.alt.trim() });
      }
      setProgress("Publicando…");
      const r = await createPost({ id: postId, caption, aspect, commentsEnabled: comments, photos: out, ...parseLink(link) });
      if (r?.error) throw new Error(r.error);
      router.push(`/publicaciones/${postId}`);
    } catch (e) {
      if (uploaded.length) await supabase.storage.from("posts").remove(uploaded);
      setError(e instanceof Error ? e.message : "No se pudo publicar. Inténtalo de nuevo.");
      setProgress(null);
    }
  }

  const busy = progress !== null;
  const full = photos.length >= maxPhotos;

  return (
    <div className="flex flex-col gap-6">
      {photos.length > 0 && (
        <section aria-labelledby={`${ids}-fotos`} className="flex flex-col gap-3">
          <h2 id={`${ids}-fotos`} className="font-display text-lg font-bold">
            Fotos <span className="text-sm font-normal text-mute tabular-nums">{photos.length} de {maxPhotos}</span>
          </h2>
          <ol className="flex flex-col gap-3">
            {photos.map((p, i) => (
              <li key={p.key} className="flex gap-3">
                <span className="relative block w-24 shrink-0 self-start overflow-hidden rounded-lg bg-card" style={{ aspectRatio: ratio }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.preview} alt="" className="size-full object-cover" />
                  <span className="absolute top-1 left-1 rounded bg-black/60 px-1.5 text-xs font-semibold text-white tabular-nums">{i + 1}</span>
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <label className="text-sm font-medium">
                    Describe la foto <span className="font-normal text-mute">(opcional)</span>
                    <input className={inputClass} value={p.alt} maxLength={300} disabled={busy}
                      onChange={(e) => setAlt(p.key, e.target.value)} placeholder="Para quien no la ve" />
                  </label>
                  <div className="-ml-2.5 flex">
                    <button type="button" onClick={() => move(i, -1)} disabled={busy || i === 0}
                      aria-label={`Mover la foto ${i + 1} antes`} className="flex size-11 items-center justify-center rounded-full hover:bg-card disabled:opacity-40">
                      <ArrowLeft aria-hidden className="size-5" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={busy || i === photos.length - 1}
                      aria-label={`Mover la foto ${i + 1} después`} className="flex size-11 items-center justify-center rounded-full hover:bg-card disabled:opacity-40">
                      <ArrowRight aria-hidden className="size-5" />
                    </button>
                    <button type="button" onClick={() => remove(p.key)} disabled={busy}
                      aria-label={`Quitar la foto ${i + 1}`} className="flex size-11 items-center justify-center rounded-full text-mute hover:bg-card hover:text-danger disabled:opacity-40">
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {!full && (
        <ImageDropzone
          onFile={add}
          multiple
          disabled={busy}
          accept={ACCEPT}
          maxSizeMb={40}
          label={photos.length ? "Añadir más fotos" : "Elige tus fotos"}
          hint={`Hasta ${maxPhotos} fotos en JPG, PNG, WebP o HEIC. Sin vídeos.`}
          preview={photos.length ? undefined : (
            <span className="flex size-16 items-center justify-center rounded-full bg-card text-mute">
              <ImagePlus aria-hidden className="size-7" />
            </span>
          )}
        />
      )}

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">Formato</legend>
        <div className="grid grid-cols-3 gap-2">
          {([["square", "Cuadrado", Square], ["portrait", "Vertical", RectangleVertical], ["original", "Original", ImageIcon]] as const).map(([v, label, Icon]) => (
            <label key={v} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${aspect === v ? "border-brand bg-brand-solid/10 text-brand" : "border-line"}`}>
              <input type="radio" name="aspect" value={v} checked={aspect === v} onChange={() => setAspect(v)} className="sr-only" />
              <Icon aria-hidden className="size-5" /> {label}
            </label>
          ))}
        </div>
        <p className="text-xs text-mute">
          {aspect === "original"
            ? "Se respeta la proporción de la primera foto (de 4:5 a 1,91:1); las demás se ajustan a ella."
            : aspect === "portrait"
              ? "Vertical 4:5: las fotos se recortan al centro."
              : "Cuadrado 1:1: las fotos se recortan al centro."}
        </p>
      </fieldset>

      <label className="text-sm font-medium">
        Pie de foto <span className="font-normal text-mute">(opcional)</span>
        <textarea className={`${inputClass} min-h-28`} value={caption} maxLength={CAPTION_MAX} disabled={busy}
          onChange={(e) => setCaption(e.target.value)} placeholder="¿Qué estás jugando?" />
        <span className="mt-1 block text-right text-xs text-mute tabular-nums">{caption.length}/{CAPTION_MAX}</span>
      </label>

      <LinkSelect options={linkOptions} value={link} onChange={setLink} disabled={busy} />

      <label className="flex min-h-12 items-center justify-between gap-4">
        <span>
          <span className="block font-medium">Permitir comentarios</span>
          <span className="block text-sm text-mute">Puedes cambiarlo después.</span>
        </span>
        <input type="checkbox" role="switch" className="switch" checked={comments} disabled={busy}
          onChange={(e) => setComments(e.target.checked)} />
      </label>

      <Notice state={error ? { error } : undefined} />
      <p role="status" className={progress ? "text-sm font-medium text-mute" : "sr-only"}>{progress}</p>
      <button type="button" onClick={publish} disabled={busy || photos.length === 0} className={buttonClass()}>
        <Send aria-hidden className="size-4" /> {busy ? "Publicando…" : "Publicar"}
      </button>
    </div>
  );
}
