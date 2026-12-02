"use client";

import { Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BanBadge } from "@/components/BanBadge";
import { buttonClass, inputClass } from "@/components/ui";
import { CARD_PAGE_SIZE, cardImage, displayName, typeLine, type Card, type CardKind } from "@/lib/cards";
import { searchCards, type CardFilters } from "../cartas/actions";
import { FilterSheet } from "../cartas/FilterSheet";
import { clearPanelFilters, countPanelFilters, withKind } from "../cartas/filters";

const KINDS: [CardKind | undefined, string][] = [[undefined, "Todas"], ["monster", "Monstruos"], ["spell", "Mágicas"], ["trap", "Trampas"]];

/**
 * Buscador de cartas con los mismos filtros que /cartas, para usarlo dentro de un panel:
 * añadir cartas al deck o elegir su portada. Cada fila lleva la acción que pase `action`.
 */
export function CardSearch({ archetypes, action, extra }: {
  archetypes: string[];
  /** Botones de cada fila (añadir al Main, al Side, elegir…). */
  action: (card: Card) => ReactNode;
  /** Línea extra bajo el tipo de cada carta, p. ej. «2 en el deck». */
  extra?: (card: Card) => ReactNode;
}) {
  const [filters, setFilters] = useState<CardFilters>({});
  const [cards, setCards] = useState<Card[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string>();
  const [sheet, setSheet] = useState(false);
  const request = useRef(0);

  const panelCount = countPanelFilters(filters);
  const active = Boolean(filters.query?.trim()) || panelCount > 0 || Boolean(filters.kind);

  useEffect(() => {
    const id = ++request.current;
    if (!active) { setCards([]); setTotal(0); setLoading(false); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      const page = await searchCards(filters);
      if (id !== request.current) return;
      setCards(page.cards);
      setTotal(page.total);
      setError(page.error);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [filters, active]);

  const loadMore = async () => {
    const id = request.current;
    setMore(true);
    const page = await searchCards(filters, cards.length);
    if (id === request.current) setCards((c) => [...c, ...page.cards]);
    setMore(false);
  };

  const update = useCallback((patch: Partial<CardFilters>) => setFilters((f) => ({ ...f, ...patch })), []);
  const changeKind = (kind: CardKind | undefined) => setFilters((f) => withKind(f, kind));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 border-b border-line px-4 pb-3">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="deck-q" className="sr-only">Buscar cartas por nombre, en español o en inglés</label>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-mute" />
            <input
              id="deck-q"
              type="search"
              value={filters.query ?? ""}
              onChange={(e) => update({ query: e.target.value || undefined })}
              placeholder="Buscar carta"
              autoComplete="off"
              enterKeyHint="search"
              className={`${inputClass} pl-10`}
            />
          </div>
          <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className={`${buttonClass("secondary")} shrink-0 px-3`}>
            <SlidersHorizontal aria-hidden className="size-5" />
            <span>Filtros</span>
            {panelCount > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-brand-solid px-1 text-xs font-bold text-on-brand">
                {panelCount}<span className="sr-only"> activos</span>
              </span>
            )}
          </button>
        </div>
        <div role="group" aria-label="Tipo de carta" className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
          {KINDS.map(([kind, label]) => {
            const on = filters.kind === kind;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => changeKind(kind)}
                className={`min-h-11 shrink-0 rounded-full border px-3 text-sm font-semibold ${
                  on ? "border-brand-solid bg-brand-solid text-on-brand" : "border-line text-ink hover:border-brand"
                }`}
              >
                {label}
              </button>
            );
          })}
          {(panelCount > 0 || filters.kind) && (
            <button type="button" onClick={() => setFilters((f) => ({ query: f.query }))} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-brand">
              <X aria-hidden className="mr-1 inline size-4" />Quitar filtros
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <p role="status" aria-live="polite" className="px-4 py-2 text-sm text-mute">
          {loading ? (
            <span className="inline-flex items-center gap-2"><Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> Buscando…</span>
          ) : error ? error
            : !active ? "Escribe un nombre, en español o en inglés, o elige un tipo o un filtro."
            : total === 0 ? "Ninguna carta coincide."
            : `${new Intl.NumberFormat("es").format(total)} ${total === 1 ? "carta" : "cartas"}`}
        </p>
        <ul className="divide-y divide-line">
          {cards.map((card) => {
            const name = displayName(card);
            return (
              <li key={card.id} className="flex items-center gap-3 px-4 py-2">
                <span className="relative block aspect-[421/614] w-10 shrink-0 overflow-hidden rounded border border-line bg-card">
                  <Image src={cardImage(card.image_ids[0] ?? card.id)} alt="" fill unoptimized className="object-cover" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{name}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-mute">
                    <span className="truncate">{typeLine(card)}</span>
                    <BanBadge status={card.ban_tcg} className="!px-1.5 !py-0" />
                  </p>
                  {extra?.(card)}
                </div>
                {action(card)}
              </li>
            );
          })}
        </ul>
        {!loading && cards.length < total && (
          <div className="flex justify-center py-3">
            <button type="button" onClick={loadMore} disabled={more} className={buttonClass("secondary")}>
              {more && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
              {more ? "Cargando…" : `Ver ${Math.min(CARD_PAGE_SIZE, total - cards.length)} más`}
            </button>
          </div>
        )}
      </div>

      <FilterSheet
        open={sheet}
        onClose={() => setSheet(false)}
        filters={filters}
        update={update}
        clear={() => setFilters(clearPanelFilters)}
        changeKind={changeKind}
        archetypes={archetypes}
        total={loading ? null : total}
      />
    </div>
  );
}

/** Marco de panel inferior (dialog nativo) para CardSearch: atrapa el foco y se cierra con Esc. */
export function SearchDialog({ open, onClose, title, aside, children }: {
  open: boolean; onClose: () => void; title: string; aside?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      // En React, el «close» del panel de filtros (otro <dialog> dentro) sube hasta aquí: solo vale el propio.
      onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-label={title}
      className="m-0 mt-auto h-[90dvh] max-h-[90dvh] w-full max-w-none rounded-t-2xl border border-line bg-bg p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:h-[80dvh] sm:max-w-lg sm:rounded-2xl"
    >
      <div className="flex h-full flex-col">
          <header className="flex items-center gap-2 py-1 pl-4 pr-1">
            <h2 className="font-display text-lg font-bold">{title}</h2>
            <div className="ml-auto text-xs text-mute tabular-nums">{aside}</div>
            <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-mute hover:text-ink" aria-label="Cerrar">
              <X aria-hidden className="size-5" />
            </button>
          </header>
          {children}
      </div>
    </dialog>
  );
}
