import { CheckCircle2, FolderHeart, Users } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/ActionButton";
import { linkClass } from "@/components/ui";
import { displayName } from "@/lib/cards";
import type { CollectionCard, MissingCard } from "@/lib/collection";
import { wantRecipeMissing } from "../../cartas/carpeta/actions";

/**
 * Qué te falta para montar la receta según tu carpeta (RF-100): copias que pide, las que
 * tienes y cuántos jugadores tienen las que faltan. Un botón las añade todas a Busco.
 */
export function RecipeMissing({ recipeId, rows, cards }: {
  recipeId: string;
  rows: MissingCard[];
  cards: Map<number, CollectionCard>;
}) {
  if (!rows.length) return null;
  const total = rows.reduce((n, r) => n + r.needed, 0);
  const have = rows.reduce((n, r) => n + Math.min(r.have, r.needed), 0);
  const missing = rows.filter((r) => r.missing > 0);
  const pct = Math.round((have / total) * 100);

  return (
    <section aria-labelledby="sec-falta" className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 id="sec-falta" className="flex items-center gap-2 font-display text-lg font-bold">
        <FolderHeart aria-hidden className="size-5 text-brand" /> Con tu carpeta
      </h2>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm">
          Tienes <span className="font-semibold tabular-nums">{have}</span> de <span className="tabular-nums">{total}</span> copias
          {missing.length > 0
            ? <>; te faltan <span className="font-semibold tabular-nums">{total - have}</span> de {missing.length} {missing.length === 1 ? "carta" : "cartas"}.</>
            : "."}
        </p>
        <div role="meter" aria-label="Copias que ya tienes" aria-valuemin={0} aria-valuemax={total} aria-valuenow={have}
          className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-ok" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {missing.length === 0 ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-ok">
          <CheckCircle2 aria-hidden className="size-4" /> Tienes todas las cartas para montarla.
        </p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line text-sm">
            {missing.map((r) => {
              const card = cards.get(r.card_id);
              return (
                <li key={r.card_id} className="flex min-h-11 items-center gap-3 py-1.5">
                  <Link href={`/cartas/${r.card_id}`} className="min-w-0 flex-1 truncate font-semibold hover:text-brand">
                    {card ? displayName(card) : `Carta ${r.card_id}`}
                  </Link>
                  <span className="shrink-0 text-mute tabular-nums">faltan {r.missing}</span>
                  {r.holders > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-ok tabular-nums" title="Jugadores que la tienen">
                      <Users aria-hidden className="size-3.5" />
                      <span className="sr-only">La tienen </span>{r.holders}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ActionButton label="Añadir lo que falta a Busco" icon="plus" action={wantRecipeMissing.bind(null, recipeId)} />
            <Link href="/cartas/carpeta?ver=cambios" className={linkClass}>Ver cambios posibles</Link>
          </div>
        </>
      )}
    </section>
  );
}
