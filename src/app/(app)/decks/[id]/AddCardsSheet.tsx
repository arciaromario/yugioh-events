"use client";

import { Loader2, Plus, Search, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { BanBadge } from "@/components/BanBadge";
import { Notice, inputClass } from "@/components/ui";
import { cardImage, displayName, typeLine, type Card } from "@/lib/cards";
import type { Legality } from "@/lib/decks";
import { searchCards } from "../../cartas/actions";

/**
 * Buscar y añadir cartas sin salir del editor (RF-52). Es un <dialog> nativo: atrapa
 * el foco y se cierra con Esc. Cada «+» añade una copia y se guarda al momento.
 */
export function AddCardsSheet({ open, onClose, onAdd, copiesOf, legality, saveError }: {
  open: boolean;
  onClose: () => void;
  onAdd: (card: Card, side: boolean) => void;
  copiesOf: (cardId: number) => number;
  legality: Legality;
  /** Error al guardar el último cambio, para verlo sin cerrar el panel. */
  saveError?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); input.current?.focus(); }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    const id = ++request.current;
    if (!q) { setCards([]); setLoading(false); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      const page = await searchCards({ query: q });
      if (id !== request.current) return;
      setCards(page.cards);
      setError(page.error);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-labelledby="add-title"
      className="m-0 mt-auto h-[88dvh] max-h-[88dvh] w-full max-w-none rounded-t-2xl border border-line bg-bg p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:h-[80dvh] sm:max-w-lg sm:rounded-2xl"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between py-1 pl-4 pr-1">
          <h2 id="add-title" className="font-display text-lg font-bold">Añadir cartas</h2>
          <p className="ml-auto mr-1 text-xs text-mute tabular-nums">Main {legality.main} · Extra {legality.extra} · Side {legality.side}</p>
          <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-mute hover:text-ink" aria-label="Cerrar">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="border-b border-line px-4 pb-3">
          <div className="relative">
            <label htmlFor="add-q" className="sr-only">Buscar cartas por nombre</label>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-mute" />
            <input
              ref={input}
              id="add-q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar carta"
              autoComplete="off"
              enterKeyHint="search"
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {saveError && <div className="border-b border-line px-4 py-2"><Notice state={{ error: saveError }} /></div>}
        <div className="flex-1 overflow-y-auto">
          <p role="status" aria-live="polite" className="px-4 py-2 text-sm text-mute">
            {loading ? (
              <span className="inline-flex items-center gap-2"><Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> Buscando…</span>
            ) : error ? error
              : !query.trim() ? "Escribe el nombre de una carta, en español o en inglés."
              : cards.length === 0 ? "Ninguna carta coincide."
              : null}
          </p>
          <ul className="divide-y divide-line">
            {cards.map((card) => {
              const have = copiesOf(card.id);
              const full = have >= 3;
              const name = displayName(card);
              return (
                <li key={card.id} className="flex items-center gap-3 px-4 py-2">
                  <span className="relative block aspect-[421/614] w-10 shrink-0 overflow-hidden rounded border border-line bg-card">
                    <Image src={cardImage(card.image_ids[0] ?? card.id)} alt="" fill unoptimized className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{name}</p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-mute">
                      <span className="truncate">{typeLine(card)}</span>
                      <BanBadge status={card.ban_tcg} className="!px-1.5 !py-0" />
                    </p>
                    {have > 0 && <p className="text-xs font-semibold text-brand tabular-nums">{have} en el deck</p>}
                  </div>
                  <button
                    type="button"
                    disabled={full}
                    onClick={() => onAdd(card, false)}
                    className={addButton}
                    aria-label={`Añadir ${name} al ${card.is_extra ? "Extra" : "Main"}`}
                  >
                    <Plus aria-hidden className="size-4" /> {card.is_extra ? "Extra" : "Main"}
                  </button>
                  <button type="button" disabled={full} onClick={() => onAdd(card, true)} className={addButton} aria-label={`Añadir ${name} al Side`}>
                    <Plus aria-hidden className="size-4" /> Side
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </dialog>
  );
}

const addButton =
  "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-line px-2 text-sm font-semibold text-brand hover:border-brand disabled:cursor-not-allowed disabled:opacity-40";
