import { ArrowLeft, Layers } from "lucide-react";
import Link from "next/link";
import { colorFor } from "@/components/Avatar";

/**
 * Bleed: on mobile the cover runs edge to edge and up under the status bar
 * (cancels the main padding); from 640px it sits inside the column with rounded corners.
 */
export const COVER_BLEED = "-mx-4 -mt-[var(--main-pt)] w-[calc(100%+2rem)] sm:mx-0 sm:mt-0 sm:w-full";
export const COVER_FRAME = "relative flex aspect-square max-h-[60svh] flex-col justify-end overflow-hidden text-white sm:rounded-2xl";

/** Top offset for floating buttons over the cover (below the status bar). */
export const COVER_TOP = { top: "calc(env(safe-area-inset-top) + 0.75rem)" };

/** Background of the cover: the photo, or the player's color with their initial in the center. */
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
      {/* Bottom gradient: over a photo it keeps the text at ≥4.5:1; over the color it only adds depth */}
      <span
        aria-hidden
        className={`absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t to-transparent ${
          url ? "from-black/80 via-black/40" : "from-black/25"
        }`}
      />
    </>
  );
}

/** Alias, name and deck over the cover. */
export function CoverIdentity({ alias, displayName, deck, as: Heading = "h1" }: {
  alias: string; displayName?: string | null; deck?: string | null; as?: "h1" | "p";
}) {
  return (
    <div className="relative px-4 pb-5">
      <Heading className="font-display text-4xl font-bold tracking-tight [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">{alias}</Heading>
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

/** Floating button over the cover (back, etc.). 44px target. */
export const coverButtonClass =
  "absolute z-10 flex min-h-11 items-center gap-1.5 rounded-full bg-black/45 px-3 text-sm font-semibold text-white backdrop-blur-sm";

export function CoverBack({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={`${coverButtonClass} left-3`} style={COVER_TOP}>
      <ArrowLeft aria-hidden className="size-4" /> {label}
    </Link>
  );
}
