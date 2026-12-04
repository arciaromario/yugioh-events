/**
 * Utilidades del navegador para preparar fotos antes de subirlas a Storage: decodificar
 * (también fotos enormes de iOS), recortar, reducir y comprimir a WebP o JPEG.
 */

export interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

/** Decodifica la foto. Si createImageBitmap falla (fotos enormes en iOS), prueba con <img>. */
export async function decodeImage(file: Blob): Promise<Decoded> {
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

export const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Recorta al centro con la proporción `ratio` (ancho / alto) y dibuja a `width` px de
 * ancho. Intenta WebP y, si el navegador no lo genera (Safari devuelve PNG), JPEG;
 * baja la calidad hasta que quepa en `maxBytes`.
 */
export async function cropToBlob(img: Decoded, ratio: number, width: number, maxBytes: number): Promise<{ blob: Blob; width: number; height: number }> {
  const srcRatio = img.width / img.height;
  const sw = srcRatio > ratio ? img.height * ratio : img.width;
  const sh = srcRatio > ratio ? img.height : img.width / ratio;
  const w = Math.min(width, Math.round(sw));
  const h = Math.round(w / ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // fondo para PNG transparentes convertidos a JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img.source, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);

  const webp = await canvasToBlob(canvas, "image/webp", 0.85);
  if (webp?.type === "image/webp" && webp.size <= maxBytes) return { blob: webp, width: w, height: h };
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const jpeg = await canvasToBlob(canvas, "image/jpeg", quality);
    if (jpeg && jpeg.size <= maxBytes) return { blob: jpeg, width: w, height: h };
  }
  throw new Error("La foto sigue pesando demasiado incluso comprimida. Prueba con otra.");
}

/** Traduce el error de Storage a un mensaje útil. */
export function uploadMessage(err: { message?: string; statusCode?: string | number } & object): string {
  const text = `${err.statusCode ?? ""} ${err.message ?? ""}`.toLowerCase();
  if (text.includes("413") || text.includes("too large") || text.includes("exceeded")) return "La foto pesa demasiado para subirla. Prueba con otra.";
  if (text.includes("mime") || text.includes("415")) return "Ese formato de imagen no se admite. Prueba con una foto en JPG o PNG.";
  if (text.includes("fetch") || text.includes("network")) return "No hay conexión. Revisa tu red e inténtalo de nuevo.";
  return "No se pudo subir la foto. Inténtalo de nuevo.";
}
