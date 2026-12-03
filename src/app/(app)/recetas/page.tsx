import { BookOpen, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { DecksTabs, RecipeSummaryCard } from "@/components/RecipeSummaryCard";
import { Empty, PageHeader, buttonClass, inputClass, linkClass } from "@/components/ui";
import { displayName } from "@/lib/cards";
import { RECIPE_ORDERS, RECIPE_TAGS } from "@/lib/domain/recipes";
import { loadRecipes, parseRecipeFilters } from "@/lib/recipes";
import { getSessionProfile } from "@/lib/supabase/server";

/**
 * Explorador de recetas (RF-87): las recetas publicadas de todos, con filtros por
 * arquetipo, autor, etiqueta, carta y legalidad, y orden por novedad, copias o votos.
 * Los filtros van en la URL para poder compartir la búsqueda.
 */
export default async function RecipesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseRecipeFilters(await searchParams);
  const { supabase } = await getSessionProfile();
  const [recipes, card] = await Promise.all([
    loadRecipes(supabase, f),
    f.carta ? supabase.from("cards").select("name, name_es").eq("id", f.carta).maybeSingle().then(({ data }) => data) : null,
  ]);
  const filtered = Boolean(f.arquetipo || f.autor || f.etiqueta || f.legal || f.favoritas);
  const withoutCard = (() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ arquetipo: f.arquetipo, autor: f.autor, etiqueta: f.etiqueta, orden: f.orden === "nuevas" ? undefined : f.orden, legal: f.legal ? "1" : undefined, favoritas: f.favoritas ? "1" : undefined })) {
      if (v) p.set(k, v);
    }
    const q = p.toString();
    return q ? `/recetas?${q}` : "/recetas";
  })();

  return (
    <>
      <PageHeader title="Recetas" />
      <div className="flex flex-col gap-3">
        <DecksTabs active="recetas" />
        <p className="text-sm text-mute">Decks que comparten los jugadores, con su guía. Copia uno a tus decks y ajústalo a tu gusto.</p>

        <form method="get" className="flex flex-col gap-3">
          {f.carta && <input type="hidden" name="carta" value={f.carta} />}
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
              Orden
              <select name="orden" defaultValue={f.orden} className={inputClass}>
                {RECIPE_ORDERS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
            <button className={buttonClass("secondary")}>Aplicar</button>
          </div>
          <details open={filtered} className="rounded-xl border border-line">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold text-brand">
              <SlidersHorizontal aria-hidden className="size-4" /> Filtros{filtered ? " (activos)" : ""}
            </summary>
            <div className="flex flex-col gap-3 border-t border-line p-3">
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Arquetipo
                <input name="arquetipo" defaultValue={f.arquetipo} maxLength={60} placeholder="Por ejemplo, Mago Oscuro" autoComplete="off" className={inputClass} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Autor
                <input name="autor" defaultValue={f.autor} maxLength={40} placeholder="Alias del jugador" autoComplete="off" className={inputClass} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Etiqueta
                <select name="etiqueta" defaultValue={f.etiqueta ?? ""} className={inputClass}>
                  <option value="">Todas</option>
                  {RECIPE_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" name="legal" value="1" defaultChecked={f.legal} className="size-5 accent-[var(--brand-solid)]" />
                Solo las legales con la banlist actual
              </label>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" name="favoritas" value="1" defaultChecked={f.favoritas} className="size-5 accent-[var(--brand-solid)]" />
                Solo mis favoritas
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button className={buttonClass()}>Filtrar</button>
                {filtered && <Link href={f.carta ? `/recetas?carta=${f.carta}` : "/recetas"} className={linkClass}>Quitar filtros</Link>}
              </div>
            </div>
          </details>
        </form>

        {f.carta && (
          <p className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card py-1 pl-3 text-sm">
            <span>Con <span className="font-semibold">{card ? displayName(card) : `la carta ${f.carta}`}</span></span>
            <Link href={withoutCard} aria-label="Quitar el filtro de carta" className="flex size-11 items-center justify-center rounded-lg text-mute hover:text-ink">
              <X aria-hidden className="size-4" />
            </Link>
          </p>
        )}

        {recipes.length === 0 ? (
          <Empty icon={BookOpen} title={filtered || f.carta ? "Ninguna receta coincide" : "Aún no hay recetas"}>
            {filtered || f.carta
              ? "Prueba con otros filtros."
              : "Publica uno de tus decks como receta desde su pantalla y será la primera."}
          </Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {recipes.map((r) => <li key={r.id}><RecipeSummaryCard recipe={r} /></li>)}
          </ul>
        )}
      </div>
    </>
  );
}
