"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Notice } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const SIZE = 256;

/** Recorta al centro, reduce a 256×256 y convierte a WebP antes de subir. */
async function toSquareWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d")!.drawImage(
    bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE,
  );
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la imagen"))), "image/webp", 0.85),
  );
}

/** Subida de avatar a Supabase Storage (RF-06). */
export function AvatarUpload({ userId, alias, url }: { userId: string; alias: string; url: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Elige una imagen");
      const blob = await toSquareWebp(file);
      const supabase = createClient();
      const path = `${userId}/avatar.webp`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, blob, { upsert: true, contentType: "image/webp", cacheControl: "3600" });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const publicUrl = `${data.publicUrl}?v=${Date.now()}`; // evita la caché del avatar anterior
      const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
      if (dbErr) throw dbErr;
      setPreview(publicUrl);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el avatar");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    await supabase.storage.from("avatars").remove([`${userId}/avatar.webp`]);
    const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    if (dbErr) setError(dbErr.message);
    else {
      setPreview(null);
      router.refresh();
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar alias={alias} url={preview} size={64} />
      <div className="flex flex-wrap gap-2">
        <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-4 text-sm font-semibold text-brand hover:bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ${busy ? "opacity-50" : ""}`}>
          {busy ? "Subiendo…" : preview ? "Cambiar foto" : "Subir foto"}
          <input ref={input} type="file" accept="image/*" className="sr-only" disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        {preview && (
          <button type="button" onClick={remove} disabled={busy}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-mute disabled:opacity-50">
            Quitar
          </button>
        )}
      </div>
      <div className="basis-full"><Notice state={error ? { error } : undefined} /></div>
    </div>
  );
}
