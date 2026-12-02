"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { COVER_FRAME, CoverArt, CoverIdentity } from "@/components/ProfileCover";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Notice } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const SIZE = 1024; // la foto se usa como portada a todo el ancho

/** Recorta al centro, reduce a 1024×1024 y convierte a WebP antes de subir. */
async function toSquareWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo leer la imagen. Prueba con otra en JPG o PNG.");
  });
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
export function AvatarUpload({ userId, alias, url, displayName, deck }: {
  userId: string; alias: string; url: string | null; displayName?: string | null; deck?: string | null;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState(url);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    const blob = await toSquareWebp(file);
    const supabase = createClient();
    const path = `${userId}/avatar.webp`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, blob, { upsert: true, contentType: "image/webp", cacheControl: "3600" });
    if (upErr) throw new Error("No se pudo subir la foto. Revisa tu conexión e inténtalo de nuevo.");
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = `${data.publicUrl}?v=${Date.now()}`; // evita la caché del avatar anterior
    const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
    if (dbErr) throw new Error("La foto se subió, pero no se pudo guardar en tu perfil. Inténtalo de nuevo.");
    setPreview(publicUrl);
    router.refresh();
  }

  async function remove() {
    setRemoving(true);
    setError(null);
    const supabase = createClient();
    await supabase.storage.from("avatars").remove([`${userId}/avatar.webp`]);
    const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    if (dbErr) setError("No se pudo quitar la foto. Inténtalo de nuevo.");
    else {
      setPreview(null);
      router.refresh();
    }
    setRemoving(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <ImageDropzone
        variant="cover"
        className={COVER_FRAME}
        onFile={upload}
        disabled={removing}
        label={preview ? "Cambiar foto" : "Subir foto"}
        hint="JPG, PNG o WebP de hasta 10 MB; se recorta cuadrada."
        preview={<CoverArt alias={alias} url={preview} />}
      >
        <CoverIdentity as="p" alias={alias} displayName={displayName} deck={deck} />
      </ImageDropzone>
      <div className="flex flex-col gap-2 px-4 sm:px-0">
        {preview && (
          <button type="button" onClick={remove} disabled={removing}
            className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-mute hover:text-danger disabled:opacity-50">
            <Trash2 aria-hidden className="size-4" /> {removing ? "Quitando…" : "Quitar foto"}
          </button>
        )}
        <Notice state={error ? { error } : undefined} />
      </div>
    </div>
  );
}
