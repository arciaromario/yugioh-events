import { Layers, Pencil } from "lucide-react";
import Link from "next/link";
import { COVER_BLEED, COVER_FRAME } from "@/components/ProfileCover";
import { cardImage } from "@/lib/cards";

/**
 * Solo la ilustración de una carta, recortada para llenar un marco. En la imagen de
 * YGOPRODeck (421 × 614) el arte ocupa de x 12 % a 88 % y de y 18 % a 70 %: se amplía
 * la carta para que ese cuadrado llene el ancho y se centra en vertical.
 */
export function CardArt({ imageId, alt = "" }: { imageId: number; alt?: string }) {
  return (
    <span aria-hidden={!alt} className="absolute inset-0 overflow-hidden bg-logo-night">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cardImage(imageId, "big")}
        alt={alt}
        className="absolute left-1/2 top-1/2 h-auto w-[132%] max-w-none -translate-x-1/2 -translate-y-[44%]"
      />
    </span>
  );
}

/**
 * Portada del deck, como la del perfil: la ilustración de su carta de portada de borde a
 * borde, con el nombre encima. El dueño tiene al lado el lápiz para editarlo.
 */
export function DeckCover({ deck, owner, editable }: {
  deck: { id: string; name: string; cover_image_id: number | null };
  owner: string;
  editable: boolean;
}) {
  return (
    <header className={`${COVER_BLEED} ${COVER_FRAME} !aspect-[4/3]`}>
      {deck.cover_image_id ? (
        <CardArt imageId={deck.cover_image_id} />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-logo-night pb-16">
          <Layers className="size-16 text-white/40" />
        </span>
      )}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
      <div className="relative flex items-end gap-2 px-4 pb-5">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">{deck.name}</h1>
          <p className="mt-1 text-white/90">
            Deck de{" "}
            <Link href={`/jugadores/${encodeURIComponent(owner)}`} className="font-semibold underline decoration-white/50 underline-offset-2 hover:decoration-white">
              {owner}
            </Link>
          </p>
        </div>
        {editable && (
          <Link
            href={`/decks/${deck.id}/editar`}
            aria-label="Editar deck"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm hover:bg-white/30"
          >
            <Pencil aria-hidden className="size-5" />
          </Link>
        )}
      </div>
    </header>
  );
}
