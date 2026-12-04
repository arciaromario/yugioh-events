"use client";

import { useRef, useState } from "react";
import { postImageUrl, postRatio, type PostAspect, type PostPhoto } from "@/lib/posts";

/**
 * Fotos de una publicación: se pasan deslizando (scroll-snap) y, en ordenador, con las
 * flechas del teclado. Muestra «2/5» y los puntos cuando hay más de una.
 * Doble toque: me gusta (como atajo; el botón del corazón sigue siendo la vía accesible).
 */
export function PhotoCarousel({ photos, aspect, alias, onDoubleTap }: {
  photos: PostPhoto[]; aspect: PostAspect; alias: string; onDoubleTap?: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = photos.length > 1;

  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative -mx-4 sm:mx-0">
      <div
        ref={track}
        onScroll={onScroll}
        onDoubleClick={onDoubleTap}
        tabIndex={many ? 0 : undefined}
        role={many ? "region" : undefined}
        aria-roledescription={many ? "carrusel" : undefined}
        aria-label={many ? `Fotos de ${alias}` : undefined}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(Math.min(index + 1, photos.length - 1));
          if (e.key === "ArrowLeft") go(Math.max(index - 1, 0));
        }}
        className="flex snap-x snap-mandatory overflow-x-auto bg-card [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:rounded-xl"
        style={{ aspectRatio: postRatio(aspect, photos) }}
      >
        {photos.map((p, i) => (
          // Imágenes de Supabase Storage; next/image necesitaría configurar el dominio de cada entorno.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={p.position}
            src={postImageUrl(p.path)}
            alt={p.alt || (many ? `Foto ${i + 1} de ${photos.length} de ${alias}` : `Foto de ${alias}`)}
            width={p.width}
            height={p.height}
            loading={i === 0 ? "eager" : "lazy"}
            draggable={false}
            className="size-full shrink-0 snap-center object-cover"
          />
        ))}
      </div>
      {many && (
        <>
          <span aria-hidden className="absolute top-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
            {index + 1}/{photos.length}
          </span>
          <div aria-hidden className="mt-2 flex justify-center gap-1.5">
            {photos.map((p, i) => (
              <span key={p.position} className={`size-1.5 rounded-full ${i === index ? "bg-brand" : "bg-line"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
