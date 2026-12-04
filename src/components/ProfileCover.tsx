import { Layers } from "lucide-react";
import { colorFor } from "@/components/Avatar";
import { PlanBadge } from "@/components/PlanBadge";
import type { PlanColor } from "@/lib/plans";

/**
 * Sangrado: en móvil la portada va de borde a borde y empieza justo bajo la app bar
 * (anula el padding del main); desde 640 px queda dentro de la columna con esquinas redondeadas.
 */
export const COVER_BLEED = "-mx-4 -mt-[var(--main-pt)] w-[calc(100%+2rem)] sm:mx-0 sm:mt-0 sm:w-full";
/**
 * Igual, pero debajo de las pestañas del perfil: en móvil va pegada a ellas (el -mt-5 anula
 * el gap-5 de los layouts del perfil) y desde 640 px deja el hueco con sus esquinas redondeadas.
 */
export const COVER_BLEED_UNDER = "-mx-4 -mt-5 w-[calc(100%+2rem)] sm:mx-0 sm:mt-0 sm:w-full";
export const COVER_FRAME = "relative flex aspect-square max-h-[60svh] flex-col justify-end overflow-hidden text-white sm:rounded-2xl";

/** Fondo de la portada: la foto, o el color del jugador con su inicial en el centro. */
export function CoverArt({ alias, url }: { alias: string; url: string | null }) {
  return (
    <>
      <span aria-hidden className="absolute inset-0" style={{ background: colorFor(alias) }} />
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Foto de ${alias}`} className="absolute inset-0 size-full object-cover" />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center pb-16">
          <span className="flex size-32 items-center justify-center rounded-full bg-white/15 font-display text-6xl font-bold ring-4 ring-white/30">
            {alias.slice(0, 1).toUpperCase()}
          </span>
        </span>
      )}
      {/* Degradado inferior: sobre una foto mantiene el texto a ≥4,5:1; sobre el color solo da profundidad */}
      <span
        aria-hidden
        className={`absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t to-transparent ${
          url ? "from-black/80 via-black/40" : "from-black/25"
        }`}
      />
    </>
  );
}

/** Alias, nombre y deck sobre la portada. */
export function CoverIdentity({ alias, displayName, deck, badge, as: Heading = "h1" }: {
  alias: string; displayName?: string | null; deck?: string | null; as?: "h1" | "p";
  /** Verificación del plan (RF-152), sobre un círculo del fondo para que se lea encima de la foto. */
  badge?: { name: string; color: PlanColor } | null;
}) {
  return (
    <div className="relative px-4 pb-5">
      <Heading className="flex items-center gap-2 font-logo text-4xl font-bold tracking-tight [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
        <span className="min-w-0 break-words">{alias}</span>
        {badge && <span className="flex shrink-0 rounded-full bg-bg p-0.5"><PlanBadge badge={badge} size="lg" /></span>}
      </Heading>
      {displayName && <p className="text-white/90">{displayName}</p>}
      {deck && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm backdrop-blur-sm">
          <Layers aria-hidden className="size-4" />
          <span className="sr-only">Deck favorito:</span>
          {deck}
        </p>
      )}
    </div>
  );
}
