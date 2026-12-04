"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { COVER_FRAME, CoverArt, CoverIdentity } from "@/components/ProfileCover";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Notice } from "@/components/ui";
import { cropToBlob, decodeImage, uploadMessage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";

const SIZE = 1024; // la foto se usa como portada a todo el ancho
const MAX_BYTES = 900 * 1024; // el bucket admite 1 MB; dejamos margen
const PATH = "avatar"; // sin extensión: el tipo real va en el contentType

/**
 * Recorta al centro y reduce a 1024×1024. Intenta WebP y, si el navegador no lo genera
 * (Safari devuelve PNG, que pesa más de 1 MB), usa JPEG. Baja la calidad hasta que quepa.
 */
async function toSquareImage(file: File): Promise<Blob> {
  const img = await decodeImage(file);
  try {
    return (await cropToBlob(img, 1, SIZE, MAX_BYTES)).blob;
  } finally {
    img.close();
  }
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
