"use client";

import { STICKY_BELOW_TABS, STICKY_TOP } from "@/components/TabBar";
import { ImageOff, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BanBadge } from "@/components/BanBadge";
import { Empty, Notice, buttonClass, inputClass } from "@/components/ui";
import { CARD_PAGE_SIZE, SORTS, cardImage, displayName, statValue, typeLine, type Card, type CardKind } from "@/lib/cards";
import type { Holding } from "@/lib/collection";
import { searchCards, type CardFilters, type CardPage } from "./actions";
import { FilterSheet } from "./FilterSheet";
import { clearPanelFilters, countPanelFilters, filtersToSearch, withKind } from "./filters";

const KINDS: [CardKind | undefined, string][] = [[undefined, "Todas"], ["monster", "Monstruos"], ["spell", "Mágicas"], ["trap", "Trampas"]];
const numberFormat = new Intl.NumberFormat("es");

interface Props {
  initialFilters: CardFilters;
  initialPage: CardPage;
  archetypes: string[];
  catalogSize: number;
  /** Mi carpeta (RF-99): marca en cada carta cuántas tengo o busco. */
  holdings?: Record<number, Holding>;
}

export function CardBrowser({ initialFilters, initialPage, archetypes, catalogSize, holdings = {}, belowTabs = false }: Props & { belowTabs?: boolean }) {
  const [filters, setFilters] = useState<CardFilters>(initialFilters);
  const [cards, setCards] = useState<Card[]>(initialPage.cards);
  const [total, setTotal] = useState(initialPage.total);
  const [error, setError] = useState(initialPage.error);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const request = useRef(0);
  const firstRun = useRef(true);
  const sentinel = useRef<HTMLDivElement>(null);

  const update = useCallback((patch: Partial<CardFilters>) => setFilters((f) => ({ ...f, ...patch })), []);

  // Buscar al cambiar el texto o los filtros (con una pausa para no buscar en cada tecla).
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    window.history.replaceState(null, "", `/cartas${filtersToSearch(filters)}`);
    const id = ++request.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const page = await searchCards(filters);
      if (id !== request.current) return; // llegó una búsqueda más nueva
      setCards(page.cards);
      setTotal(page.total);
      setError(page.error);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [filters]);

  const hasMore = cards.length < total;
  const loadMore = useCallback(async () => {
    if (loadingMore || loading || !hasMore) return;
    const id = request.current;
    setLoadingMore(true);
    const page = await searchCards(filters, cards.length);
    if (id === request.current) {
      setCards((prev) => [...prev, ...page.cards]);
      setError(page.error);
    }
    setLoadingMore(false);
  }, [cards.length, filters, hasMore, loading, loadingMore]);

  // Scroll infinito: carga la siguiente página al acercarse al final.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver((e) => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: "600px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const panelCount = countPanelFilters(filters);
  const searching = Boolean(filters.query?.trim()) || panelCount > 0 || Boolean(filters.kind);
  const sort = filters.sort ?? (filters.query?.trim() ? "relevance" : "name");

  const changeKind = (kind: CardKind | undefined) => setFilters((f) => withKind(f, kind));
  const clearPanel = () => setFilters(clearPanelFilters);

  return (
    <div className="flex flex-col gap-3">
      {/* Buscador y tipo fijos bajo la AppBar (h-14 + borde + zona segura), con su mismo fondo. */}
      <div className={`sticky ${belowTabs ? STICKY_BELOW_TABS : STICKY_TOP} z-10 -mx-4 -mt-2 flex flex-col gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur`}>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="card-q" className="sr-only">Buscar cartas por nombre, en español o en inglés</label>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-mute" />
          <input
            id="card-q"
            type="search"
            value={filters.query ?? ""}
            onChange={(e) => update({ query: e.target.value || undefined })}
            placeholder="Buscar carta"
            autoComplete="off"
            enterKeyHint="search"
            className={`${inputClass} pl-10 [&::-webkit-search-cancel-button]:hidden ${filters.query ? "pr-11" : ""}`}
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => update({ query: undefined })}
              className="absolute right-0 top-0 flex size-11 items-center justify-center text-mute hover:text-ink"
              aria-label="Borrar búsqueda"
            >
              <X aria-hidden className="size-5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className={`${buttonClass("secondary")} shrink-0 px-3`}
          aria-haspopup="dialog"
        >
          <SlidersHorizontal aria-hidden className="size-5" />
          <span>Filtros</span>
          {panelCount > 0 && (
            <span className="grid min-w-5 place-items-center rounded-full bg-brand-solid px-1 text-xs font-bold text-on-brand">
              {panelCount}<span className="sr-only"> activos</span>
            </span>
          )}
        </button>
      </form>

      <div role="group" aria-label="Tipo de carta" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {KINDS.map(([kind, label]) => {
          const active = filters.kind === kind;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => changeKind(kind)}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
                active ? "border-brand-solid bg-brand-solid text-on-brand" : "border-line bg-bg text-ink hover:border-brand"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-mute">
          {loading ? (
            <><Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> Buscando…</>
          ) : (
            `${numberFormat.format(total)} ${total === 1 ? "carta" : "cartas"}`
          )}
        </p>
        <label className="flex items-center gap-2 text-sm text-mute">
          Orden
          <select
            value={sort}
            onChange={(e) => update({ sort: e.target.value as CardFilters["sort"] })}
            className="min-h-11 rounded-lg border border-line bg-bg px-2 font-semibold text-ink focus:border-brand"
          >
            {SORTS.filter(([v]) => v !== "relevance" || filters.query?.trim()).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>

      <Notice state={{ error }} />

      {cards.length === 0 && !loading ? (
        <Empty>
          {catalogSize === 0 && !searching
            ? "El catálogo de cartas aún no está cargado. Pide a un admin que lo sincronice."
            : "Ninguna carta coincide. Prueba con otro nombre o quita algún filtro."}
        </Empty>
      ) : (
        <ul
          aria-busy={loading}
          className={`grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6 ${loading ? "opacity-60" : ""} transition-opacity`}
        >
          {cards.map((card, i) => <CardTile key={card.id} card={card} eager={i < 6} holding={holdings[card.id]} />)}
        </ul>
      )}

      {hasMore && (
        <div ref={sentinel} className="flex justify-center py-2">
          <button type="button" onClick={loadMore} disabled={loadingMore} className={buttonClass("secondary")}>
            {loadingMore && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
            {loadingMore ? "Cargando…" : `Ver ${Math.min(CARD_PAGE_SIZE, total - cards.length)} más`}
          </button>
        </div>
      )}

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        update={update}
        clear={clearPanel}
        changeKind={changeKind}
        archetypes={archetypes}
        total={loading ? null : total}
      />
    </div>
  );
}

function CardTile({ card, eager, holding }: { card: Card; eager: boolean; holding?: Holding }) {
  const imageId = card.image_ids[0];
  const atk = statValue(card.atk);
  return (
    <li>
      <Link href={`/cartas/${card.id}`} className="group flex flex-col gap-1.5 rounded-lg">
        <span className="relative block aspect-[421/614] overflow-hidden rounded-md border border-line bg-card">
          {imageId ? (
            <Image
              src={cardImage(imageId)}
              alt=""
              fill
              unoptimized
              loading={eager ? "eager" : "lazy"}
              className="object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          ) : (
            <ImageOff aria-hidden className="absolute inset-0 m-auto size-8 text-mute" />
          )}
          <BanBadge status={card.ban_tcg} className="absolute left-1 top-1 shadow-sm" />
          {(holding?.have || holding?.want) ? (
            <span className="absolute inset-x-1 bottom-1 flex flex-wrap gap-1">
              {holding.have > 0 && <span className="rounded bg-bg/95 px-1.5 py-1 text-[11px] font-bold leading-none text-ok shadow-sm ring-1 ring-line tabular-nums">Tengo {holding.have}</span>}
              {holding.want > 0 && <span className="rounded bg-bg/95 px-1.5 py-1 text-[11px] font-bold leading-none text-brand shadow-sm ring-1 ring-line tabular-nums">Busco {holding.want}</span>}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-brand">{displayName(card)}</span>
        <span className="-mt-1 truncate text-xs text-mute">
          {card.kind === "monster"
            ? [card.link_rating != null ? `Link ${card.link_rating}` : card.level != null ? `${card.frame_type.startsWith("xyz") ? "Rango" : "Nivel"} ${card.level}` : null,
               atk != null ? `ATK ${atk}` : null].filter(Boolean).join(" · ")
            : typeLine(card)}
        </span>
      </Link>
    </li>
  );
}

