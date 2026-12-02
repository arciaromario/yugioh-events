"use client";

import { useState, useEffect, useCallback, FormEvent, useRef } from "react";
import { Search, Filter, X, ExternalLink } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { searchCards, getArchetypes, getRaces, type CardSearchResult, type CardSearchFilters } from "@/app/actions";
import { buttonClass, inputClass, Empty, Notice } from "@/components/ui";

const CARD_TYPES = [
  { value: "monster", label: "Monstruo" },
  { value: "spell", label: "Mágica" },
  { value: "trap", label: "Trampa" },
] as const;

const MONSTER_TYPES = [
  { value: "normal", label: "Normal" },
  { value: "effect", label: "Efecto" },
  { value: "ritual", label: "Ritual" },
  { value: "fusion", label: "Fusión" },
  { value: "synchro", label: "Sincro" },
  { value: "xyz", label: "XYZ" },
  { value: "pendulum", label: "Péndulo" },
  { value: "link", label: "Enlace" },
] as const;

const ATTRIBUTES = [
  { value: "dark", label: "OSCURIDAD" },
  { value: "earth", label: "TIERRA" },
  { value: "fire", label: "FUEGO" },
  { value: "light", label: "LUZ" },
  { value: "water", label: "AGUA" },
  { value: "wind", label: "VIENTO" },
  { value: "divine", label: "DIVINA" },
] as const;

type FilterKey = keyof CardSearchFilters;

function updateFilter<K extends FilterKey>(
  setFilters: React.Dispatch<React.SetStateAction<CardSearchFilters>>,
  key: K,
  value: CardSearchFilters[K]
) {
  setFilters(prev => ({ ...prev, [key]: value }));
}

export default function CartasPage() {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<CardSearchFilters>({
    card_type: undefined,
    monster_type: undefined,
    attribute: undefined,
    race: undefined,
    archetype: undefined,
    level_min: undefined,
    level_max: undefined,
    rank_min: undefined,
    rank_max: undefined,
    link_min: undefined,
    link_max: undefined,
    atk_min: undefined,
    atk_max: undefined,
    def_min: undefined,
    def_max: undefined,
  });
  const [results, setResults] = useState<CardSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [archetypes, setArchetypes] = useState<string[]>([]);
  const [races, setRaces] = useState<string[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const hasActiveFilters = Object.values(filters).some(v => v !== undefined && v !== "");
  const hasActiveSearch = Boolean(query) || hasActiveFilters;

  useEffect(() => {
    getArchetypes().then(setArchetypes);
    getRaces().then(setRaces);
  }, []);

  const resetPagination = useCallback(() => {
    setResults([]);
    setHasMore(true);
  }, []);

  // Reiniciar paginación al cambiar query o filtros
  useEffect(() => {
    resetPagination();
  }, [query, filters.card_type, filters.monster_type, filters.attribute, filters.race, filters.archetype,
    filters.level_min, filters.level_max, filters.rank_min, filters.rank_max,
    filters.link_min, filters.link_max, filters.atk_min, filters.atk_max,
    filters.def_min, filters.def_max, resetPagination]);

  const doSearch = useCallback(async (isLoadMore = false) => {
    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);
    setApiError(null);
    const searchFilters: CardSearchFilters = {
      ...filters,
      query: query || undefined,
      limit: 20,
      offset: isLoadMore ? results.length : 0,
    };
    try {
      const data = await searchCards(searchFilters);
      if (isLoadMore) {
        setResults(prev => [...prev, ...data.cards]);
      } else {
        setResults(data.cards);
      }
      setHasMore(data.cards.length === 20);
      setApiError(data.apiError ?? null);
    } catch {
      setError("Error al buscar cartas. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [query, filters, results.length]);

  // Búsqueda al cambiar query o filtros (con debounce)
  useEffect(() => {
    const t = setTimeout(() => doSearch(false), 300);
    return () => clearTimeout(t);
  }, [doSearch]);

  // Infinite scroll cuando no hay búsqueda activa
  useEffect(() => {
    if (hasActiveSearch) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
          doSearch(true);
        }
      },
      { threshold: 0.1 }
    );
    const el = sentinelRef.current;
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loading, hasActiveSearch, doSearch]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch(false);
  };

  const clearFilters = () => {
    setFilters({
      card_type: undefined,
      monster_type: undefined,
      attribute: undefined,
      race: undefined,
      archetype: undefined,
      level_min: undefined,
      level_max: undefined,
      rank_min: undefined,
      rank_max: undefined,
      link_min: undefined,
      link_max: undefined,
      atk_min: undefined,
      atk_max: undefined,
      def_min: undefined,
      def_max: undefined,
    });
  };

  const renderCard = (card: CardSearchResult) => (
    <Link
      key={card.id}
      href={`/cartas/${card.id}`}
      className="group flex gap-3 p-3 rounded-xl border border-line bg-card transition-colors hover:bg-card/80"
    >
      {card.image_url && (
        <Image
          src={card.image_url}
          alt=""
          width={80}
          height={114}
          className="flex-shrink-0 rounded-lg object-cover border border-line"
          loading="lazy"
          sizes="80px"
        />
      )}
      <div className="min-w-0 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-semibold truncate group-hover:text-brand transition-colors">{card.name}</h3>
          <div className="flex flex-wrap gap-1 mt-1 text-xs text-mute">
            <span className="px-2 py-0.5 rounded bg-card border border-line">
              {card.card_type === "monster" ? "Monstruo" : card.card_type === "spell" ? "Mágica" : "Trampa"}
            </span>
            {card.monster_type && (
              <span className="px-2 py-0.5 rounded bg-card border border-line">
                {MONSTER_TYPES.find(m => m.value === card.monster_type)?.label ?? card.monster_type}
              </span>
            )}
            {card.attribute && (
              <span className={`px-2 py-0.5 rounded bg-card border border-line capitalize ${card.attribute}`}>
                {ATTRIBUTES.find(a => a.value === card.attribute)?.label ?? card.attribute}
              </span>
            )}
            {card.race && (
              <span className="px-2 py-0.5 rounded bg-card border border-line">
                {card.race}
              </span>
            )}
            {card.archetype && (
              <span className="px-2 py-0.5 rounded bg-gold/10 border border-gold/30 text-gold">
                {card.archetype}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 text-sm text-mute mt-2">
          {card.level != null && <span>★ {card.level}</span>}
          {card.rank != null && <span>✦ {card.rank}</span>}
          {card.link_rating != null && <span>⎋ {card.link_rating}</span>}
          {card.atk != null && <span>ATK {card.atk}</span>}
          {card.def != null && <span>DEF {card.def}</span>}
        </div>
      </div>
      <ExternalLink className="flex-shrink-0 text-mute group-hover:text-brand transition-colors" aria-label="Ver detalle" />
    </Link>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Buscador principal */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="search" className="sr-only">Buscar cartas</label>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-mute" aria-hidden />
          <input
            id="search"
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar por nombre... (ej. Blue-Eyes)"
            className={`${inputClass} pl-10 pr-10`}
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-mute hover:text-ink"
              aria-label="Limpiar búsqueda"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters(true)}
          className={`${buttonClass("secondary")} gap-2 min-w-12`}
          aria-expanded={showFilters}
          aria-haspopup="dialog"
        >
          <Filter className="size-4" aria-hidden />
          <span className="hidden sm:inline">Filtros</span>
        </button>
      </form>

      {/* Modal / popover de filtros */}
      {showFilters && (
        <>
          <div
            className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-sm"
            onClick={() => setShowFilters(false)}
            aria-hidden="true"
          />
          <div
            className="fixed left-4 right-4 top-4 z-50 max-h-[90vh] rounded-xl border border-line bg-card p-6 shadow-lg overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Filtros de búsqueda"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Filtros</h3>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="rounded-full p-1.5 text-mute hover:bg-card hover:text-ink transition-colors"
                aria-label="Cerrar filtros"
              >
                <X className="size-5" />
              </button>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mb-4 text-sm text-brand hover:underline"
              >
                Limpiar todo
              </button>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="card_type" className="block text-sm font-medium text-mute mb-1">Tipo</label>
                <select
                  id="card_type"
                  value={filters.card_type || ""}
                  onChange={e => updateFilter(setFilters, "card_type", (e.target.value as CardSearchFilters["card_type"]) || undefined)}
                  className={inputClass}
                >
                  <option value="">Todos</option>
                  {CARD_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>

              {filters.card_type === "monster" && (
                <div>
                  <label htmlFor="monster_type" className="block text-sm font-medium text-mute mb-1">Tipo de monstruo</label>
                  <select
                    id="monster_type"
                    value={filters.monster_type || ""}
                    onChange={e => updateFilter(setFilters, "monster_type", (e.target.value as CardSearchFilters["monster_type"]) || undefined)}
                    className={inputClass}
                  >
                    <option value="">Todos</option>
                    {MONSTER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
              )}

              {filters.card_type === "monster" && (
                <div>
                  <label htmlFor="attribute" className="block text-sm font-medium text-mute mb-1">Atributo</label>
                  <select
                    id="attribute"
                    value={filters.attribute || ""}
                    onChange={e => updateFilter(setFilters, "attribute", (e.target.value as CardSearchFilters["attribute"]) || undefined)}
                    className={inputClass}
                  >
                    <option value="">Todos</option>
                    {ATTRIBUTES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="race" className="block text-sm font-medium text-mute mb-1">Raza</label>
                <input
                  id="race"
                  type="text"
                  value={filters.race || ""}
                  onChange={e => updateFilter(setFilters, "race", e.target.value || undefined)}
                  className={inputClass}
                  list="races-list"
                  placeholder="Escribe o elige..."
                />
                <datalist id="races-list">
                  {races.map(r => <option key={r} value={r} />)}
                </datalist>
              </div>

              <div>
                <label htmlFor="archetype" className="block text-sm font-medium text-mute mb-1">Arquetipo</label>
                <input
                  id="archetype"
                  type="text"
                  value={filters.archetype || ""}
                  onChange={e => updateFilter(setFilters, "archetype", e.target.value || undefined)}
                  className={inputClass}
                  list="archetypes-list"
                  placeholder="Escribe o elige..."
                />
                <datalist id="archetypes-list">
                  {archetypes.map(a => <option key={a} value={a} />)}
                </datalist>
              </div>

              <div>
                <label htmlFor="level_min" className="block text-sm font-medium text-mute mb-1">Nivel mín/máx</label>
                <div className="flex gap-2">
                  <input
                    id="level_min"
                    type="number"
                    min="1"
                    max="12"
                    value={filters.level_min ?? ""}
                    onChange={e => updateFilter(setFilters, "level_min", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Mín"
                  />
                  <input
                    id="level_max"
                    type="number"
                    min="1"
                    max="12"
                    value={filters.level_max ?? ""}
                    onChange={e => updateFilter(setFilters, "level_max", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Máx"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rank_min" className="block text-sm font-medium text-mute mb-1">Rango mín/máx</label>
                <div className="flex gap-2">
                  <input
                    id="rank_min"
                    type="number"
                    min="1"
                    max="12"
                    value={filters.rank_min ?? ""}
                    onChange={e => updateFilter(setFilters, "rank_min", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Mín"
                  />
                  <input
                    id="rank_max"
                    type="number"
                    min="1"
                    max="12"
                    value={filters.rank_max ?? ""}
                    onChange={e => updateFilter(setFilters, "rank_max", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Máx"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="link_min" className="block text-sm font-medium text-mute mb-1">Enlace mín/máx</label>
                <div className="flex gap-2">
                  <input
                    id="link_min"
                    type="number"
                    min="1"
                    max="8"
                    value={filters.link_min ?? ""}
                    onChange={e => updateFilter(setFilters, "link_min", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Mín"
                  />
                  <input
                    id="link_max"
                    type="number"
                    min="1"
                    max="8"
                    value={filters.link_max ?? ""}
                    onChange={e => updateFilter(setFilters, "link_max", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Máx"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="atk_min" className="block text-sm font-medium text-mute mb-1">ATK mín/máx</label>
                <div className="flex gap-2">
                  <input
                    id="atk_min"
                    type="number"
                    min="0"
                    max="5000"
                    step="100"
                    value={filters.atk_min ?? ""}
                    onChange={e => updateFilter(setFilters, "atk_min", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Mín"
                  />
                  <input
                    id="atk_max"
                    type="number"
                    min="0"
                    max="5000"
                    step="100"
                    value={filters.atk_max ?? ""}
                    onChange={e => updateFilter(setFilters, "atk_max", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Máx"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="def_min" className="block text-sm font-medium text-mute mb-1">DEF mín/máx</label>
                <div className="flex gap-2">
                  <input
                    id="def_min"
                    type="number"
                    min="0"
                    max="5000"
                    step="100"
                    value={filters.def_min ?? ""}
                    onChange={e => updateFilter(setFilters, "def_min", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Mín"
                  />
                  <input
                    id="def_max"
                    type="number"
                    min="0"
                    max="5000"
                    step="100"
                    value={filters.def_max ?? ""}
                    onChange={e => updateFilter(setFilters, "def_max", e.target.value ? Number(e.target.value) : undefined)}
                    className={`${inputClass} w-1/2`}
                    placeholder="Máx"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className={buttonClass("secondary") + " flex-1"}
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => { setShowFilters(false); doSearch(false); }}
                className={buttonClass("primary") + " flex-1"}
              >
                Aplicar filtros
              </button>
            </div>
          </div>
        </>
      )}

      {/* Resultados */}
      <div className="flex items-center justify-between text-sm text-mute">
        <span>
          {!hasActiveSearch && results.length === 0
            ? "Cartas"
            : results.length > 0
              ? `${results.length} carta${results.length !== 1 ? "s" : ""}`
              : "No se encontraron cartas"}
          {apiError && <span className="ml-2 text-xs text-gold">(incluye resultados de YGOPRODeck)</span>}
        </span>
        {loading && <span className="flex items-center gap-1">Buscando…</span>}
        {loadingMore && <span className="flex items-center gap-1">Cargando…</span>}
      </div>

      {error && <Notice state={{ error }} />}
      {apiError && <Notice state={{ error: apiError }} />}

      {results.length === 0 && !loading && !loadingMore && !error && !apiError ? (
        <Empty>
          {!hasActiveSearch
            ? "No hay cartas todavía. Busca por nombre o abre los filtros para explorar."
            : "No hay cartas que coincidan con tu búsqueda. Prueba a quitar filtros o busca otro nombre."}
        </Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {results.map(renderCard)}
          </div>

          {/* Sentinel para infinite scroll */}
          {!hasActiveSearch && hasMore && !loadingMore && (
            <div ref={sentinelRef} className="h-12 w-full" />
          )}

          {loadingMore && (
            <div className="text-center py-4">
              <span className="flex items-center gap-1 text-sm text-mute">Cargando…</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}