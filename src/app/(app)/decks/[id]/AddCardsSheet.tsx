"use client";

import { Plus } from "lucide-react";
import { Notice } from "@/components/ui";
import { displayName, type Card } from "@/lib/cards";
import type { Legality } from "@/lib/decks";
import { CardSearch, SearchDialog } from "../CardSearch";

/**
 * Buscar y añadir cartas sin salir del editor (RF-52), con los mismos filtros que /cartas.
 * Cada «+» añade una copia y se guarda al momento.
 */
export function AddCardsSheet({ open, onClose, onAdd, copiesOf, legality, saveError, archetypes }: {
  open: boolean;
  onClose: () => void;
  onAdd: (card: Card, side: boolean) => void;
  copiesOf: (cardId: number) => number;
  legality: Legality;
  /** Error al guardar el último cambio, para verlo sin cerrar el panel. */
  saveError?: string;
  archetypes: string[];
}) {
  return (
    <SearchDialog
      open={open}
      onClose={onClose}
      title="Añadir cartas"
      aside={`Main ${legality.main} · Extra ${legality.extra} · Side ${legality.side}`}
    >
      {saveError && <div className="px-4 pb-2"><Notice state={{ error: saveError }} /></div>}
      <CardSearch
        archetypes={archetypes}
        extra={(card) => {
          const have = copiesOf(card.id);
          return have > 0 ? <p className="text-xs font-semibold text-brand tabular-nums">{have} en el deck</p> : null;
        }}
        action={(card) => {
          const full = copiesOf(card.id) >= 3;
          const name = displayName(card);
          const zone = card.is_extra ? "Extra" : "Main";
          return (
            <span className="flex shrink-0 overflow-hidden rounded-lg border border-line">
              <button type="button" disabled={full} onClick={() => onAdd(card, false)} className={addButton} aria-label={`Añadir ${name} al ${zone}`}>
                <Plus aria-hidden className="size-4" /> {zone}
              </button>
              <button type="button" disabled={full} onClick={() => onAdd(card, true)} className={`${addButton} border-l border-line`} aria-label={`Añadir ${name} al Side`}>
                <Plus aria-hidden className="size-4" /> Side
              </button>
            </span>
          );
        }}
      />
    </SearchDialog>
  );
}

// Main/Extra y Side, como un solo control con dos mitades: el «+» arriba y la zona debajo,
// para que el nombre de la carta tenga sitio.
const addButton =
  "flex min-h-11 w-12 flex-col items-center justify-center text-xs font-semibold leading-tight text-brand hover:bg-brand-solid/10 disabled:cursor-not-allowed disabled:opacity-40";
