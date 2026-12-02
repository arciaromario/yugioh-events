import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";

/**
 * Imagen de carta re-hospedada (RF-46, RNF-10). La guía de YGOPRODeck prohíbe
 * enlazar sus imágenes: la primera vez que alguien pide una, se copia al bucket
 * card-images en WebP (RNF-13); después solo se redirige a Storage. La redirección es permanente,
 * así que el navegador no vuelve a pasar por aquí.
 */
const BUCKET = "card-images";
const SOURCE = { small: "cards_small", big: "cards" } as const;

// Como mucho 5 descargas por segundo desde esta instancia (el límite de la API es 20).
let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 200;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const size = request.nextUrl.searchParams.get("size") === "big" ? "big" : "small";
  if (!/^\d{1,10}$/.test(id)) return new NextResponse("Imagen no válida", { status: 400 });

  const supabase = await createClient();
  const path = `${size}/${id}.webp`;
  const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const redirect = () => NextResponse.redirect(publicUrl, 308);

  const cached = await fetch(publicUrl, { method: "HEAD", cache: "no-store" });
  if (cached.ok) return redirect();

  // Solo se copian ilustraciones de cartas del catálogo.
  const { data: card } = await supabase.from("cards").select("id").contains("image_ids", [Number(id)]).limit(1).maybeSingle();
  if (!card) return new NextResponse("Carta no encontrada", { status: 404 });

  await throttle();
  const source = await fetch(`https://images.ygoprodeck.com/images/${SOURCE[size]}/${id}.jpg`, {
    headers: { "User-Agent": "yugioh-events/1.0" },
  });
  if (!source.ok) {
    console.error(`Imagen ${path}: YGOPRODeck respondió ${source.status}`);
    return new NextResponse("Imagen no disponible", { status: 502 });
  }
  // WebP a calidad 70: medido con Mago Oscuro, la pequeña pesa un 30 % menos que la JPEG
  // original y la grande un 45 % menos, sin diferencia visible.
  const body = await sharp(Buffer.from(await source.arrayBuffer())).webp({ quality: 70 }).toBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  // Si otra petición la subió a la vez, ya está: se redirige igual.
  if (error && !/exists|duplicate/i.test(error.message)) {
    console.error(`Imagen ${path}:`, error.message);
    return new NextResponse(new Uint8Array(body), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600" } });
  }
  return redirect();
}
