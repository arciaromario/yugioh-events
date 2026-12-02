"use client";

import { Check, ImagePlus } from "lucide-react";
import { useState } from "react";
import { CardArt } from "@/components/DeckCover";
import { buttonClass } from "@/components/ui";
import { displayName } from "@/lib/cards";
import { CardSearch, SearchDialog } from "./CardSearch";

export interface CoverCard { id: number; name: string; name_es: string | null; image_id: number }

/**
 * Elegir la carta de portada del deck (RF-57) con el buscador y sus filtros. Guarda el
 * passcode en un campo oculto `cover_card_id` del formulario que la contiene.
 */
export function CoverPicker({ initial, archetypes }: { initial: CoverCard | null; archetypes: string[] }) {
  const [cover, setCover] = useState(initial);
  const [open, setOpen] = useState(false);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">Portada</legend>
      <input type="hidden" name="cover_card_id" value={cover?.id ?? ""} />
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border bg-card text-mute hover:border-brand hover:text-brand ${cover ? "border-line" : "border-dashed border-line"}`}
      >
        {cover ? (
          <>
            <CardArt imageId={cover.image_id} />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
            <span className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-left text-white">
              <span className="min-w-0 truncate font-semibold">{displayName(cover)}</span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold backdrop-blur-sm">
                <ImagePlus aria-hidden className="size-4" /> Cambiar
              </span>
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 px-6 text-center text-sm font-semibold">
            <ImagePlus aria-hidden className="size-8" />
            Elige una carta para la portada del deck
          </span>
        )}
      </button>

      <SearchDialog open={open} onClose={() => setOpen(false)} title="Elegir portada">
        <CardSearch
          archetypes={archetypes}
          action={(card) => {
            const chosen = cover?.id === card.id;
            return (
              <button
                type="button"
                onClick={() => {
                  setCover({ id: card.id, name: card.name, name_es: card.name_es, image_id: card.image_ids[0] ?? card.id });
                  setOpen(false);
                }}
                aria-label={`Usar ${displayName(card)} como portada`}
                aria-pressed={chosen}
                className={`${buttonClass(chosen ? "primary" : "secondary")} min-h-11 shrink-0 px-3 text-sm`}
              >
                {chosen ? <Check aria-hidden className="size-4" /> : null} {chosen ? "Elegida" : "Elegir"}
              </button>
            );
          }}
        />
      </SearchDialog>
    </fieldset>
  );
}
