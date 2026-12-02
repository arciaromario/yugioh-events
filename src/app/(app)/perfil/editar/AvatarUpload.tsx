"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { COVER_FRAME, CoverArt, CoverIdentity } from "@/components/ProfileCover";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Notice } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const SIZE = 1024; // la foto se usa como portada a todo el ancho
const MAX_BYTES = 900 * 1024; // el bucket admite 1 MB; dejamos margen
const PATH = "avatar"; // sin extensión: el tipo real va en el contentType

/** Decodifica la foto. Si createImageBitmap falla (fotos enormes en iOS), prueba con <img>. */
async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("No se pudo leer la imagen. Prueba con otra foto en JPG o PNG.");
    }
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Recorta al centro y reduce a 1024×1024. Intenta WebP y, si el navegador no lo genera
 * (Safari devuelve PNG, que pesa más de 1 MB), usa JPEG. Baja la calidad hasta que quepa.
 */
async function toSquareImage(file: File): Promise<Blob> {
  const img = await decode(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // fondo para PNG transparentes convertidos a JPEG
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(img.source, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  img.close();

  const webp = await toBlob(canvas, "image/webp", 0.85);
  if (webp?.type === "image/webp" && webp.size <= MAX_BYTES) return webp;
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const jpeg = await toBlob(canvas, "image/jpeg", quality);
    if (jpeg && jpeg.size <= MAX_BYTES) return jpeg;
  }
  throw new Error("La foto sigue pesando demasiado incluso comprimida. Prueba con otra.");
}

/** Traduce el error de Storage a un mensaje útil. */
function uploadMessage(err: { message?: string; statusCode?: string | number } & object): string {
  const text = `${err.statusCode ?? ""} ${err.message ?? ""}`.toLowerCase();
  if (text.includes("413") || text.includes("too large") || text.includes("exceeded")) return "La foto pesa demasiado para subirla. Prueba con otra.";
  if (text.includes("mime") || text.includes("415")) return "Ese formato de imagen no se admite. Prueba con una foto en JPG o PNG.";
  if (text.includes("fetch") || text.includes("network")) return "No hay conexión. Revisa tu red e inténtalo de nuevo.";
  return "No se pudo subir la foto. Inténtalo de nuevo.";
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
    const blob = await toSquareImage(file);
    const supabase = createClient();
    const path = `${userId}/${PATH}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: "3600" });
    if (upErr) throw new Error(uploadMessage(upErr));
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
    await supabase.storage.from("avatars").remove([`${userId}/${PATH}`, `${userId}/avatar.webp`]); // y el nombre antiguo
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
        accept={["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]}
        maxSizeMb={40}
        hint="JPG, PNG, WebP o HEIC de hasta 40 MB; se recorta cuadrada y se reduce antes de subirla."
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
