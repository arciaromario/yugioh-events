"use client";

import { Loader2, Plus, Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Notice, inputClass } from "@/components/ui";
import { cardImage, displayName, type Card } from "@/lib/cards";
import { KIND_LABEL, type CollectionKind, type Holding } from "@/lib/collection";
import { searchCards } from "../actions";
import { setCollection } from "./actions";

/**
 * Buscar una carta y sumarla a Tengo o Busco sin salir de la carpeta (RF-99). Cada toque
 * en «+» suma una copia.
 */
export function AddToCollection({ kind, holdings }: { kind: CollectionKind; holdings: Record<number, Holding> }) {
  const id = useId();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState<Record<number, number>>({});
  const [state, setState] = useState<{ error?: string; ok?: string }>();
  const [pending, start] = useTransition();
  const request = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults([]); setLoading(false); return; }
    const n = ++request.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const page = await searchCards({ query: q, sort: "relevance" });
      if (n !== request.current) return;
      setResults(page.cards.slice(0, 6));
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const current = (cardId: number) => added[cardId] ?? holdings[cardId]?.[kind] ?? 0;

  const add = (card: Card) => {
    const next = Math.min(99, current(card.id) + 1);
    setAdded((a) => ({ ...a, [card.id]: next }));
    setState(undefined);
    start(async () => {
      const r = await setCollection(card.id, kind, next);
      if (r.error) {
        setAdded((a) => ({ ...a, [card.id]: next - 1 }));
        setState({ error: r.error });
      } else {
        setState({ ok: `«${displayName(card)}»: ${next} en ${KIND_LABEL[kind]}.` });
        router.refresh();
      }
    });
  };

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
      <h2 id={`${id}-t`} className="text-sm font-semibold">Añadir a {KIND_LABEL[kind]}</h2>
      <div className="relative">
        <label htmlFor={`${id}-q`} className="sr-only">Buscar una carta por nombre</label>
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-mute" />
        <input
          id={`${id}-q`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nombre de la carta"
          autoComplete="off"
          enterKeyHint="search"
          className={`${inputClass} pl-10`}
        />
        {loading && <Loader2 aria-hidden className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-mute motion-reduce:animate-none" />}
      </div>
      {query.trim().length >= 2 && !loading && results.length === 0 && (
        <p className="text-sm text-mute">Ninguna carta se llama así.</p>
      )}
      {results.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {results.map((c) => {
            const n = current(c.id);
            return (
              <li key={c.id} className="flex min-h-14 items-center gap-3 py-1.5">
                <span className="relative block aspect-[421/614] w-9 shrink-0 overflow-hidden rounded border border-line bg-bg">
                  {c.image_ids[0] && <Image src={cardImage(c.image_ids[0])} alt="" fill unoptimized className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{displayName(c)}</span>
                  <span className="block text-xs text-mute tabular-nums">{n ? `${n} en ${KIND_LABEL[kind]}` : `No está en ${KIND_LABEL[kind]}`}</span>
                </span>
                <button
                  type="button"
                  onClick={() => add(c)}
                  disabled={pending || n >= 99}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line bg-bg text-brand hover:border-brand disabled:opacity-40"
                  aria-label={`Sumar una copia de «${displayName(c)}» a ${KIND_LABEL[kind]}`}
                >
                  <Plus aria-hidden className="size-5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Notice state={state} />
    </section>
  );
}
