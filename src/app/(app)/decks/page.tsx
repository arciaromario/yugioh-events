import { BadgeCheck, Layers, Plus } from "lucide-react";
import Link from "next/link";
import { DeckSummaryCard } from "@/components/DeckSummaryCard";
import { DecksTabs, RecipeSummaryCard } from "@/components/RecipeSummaryCard";
import { Fab } from "@/components/Fab";
import { Empty, PageHeader, linkClass } from "@/components/ui";
import { loadDeckLimit, loadDeckSummaries } from "@/lib/decks";
import { loadAuthorRecipes } from "@/lib/recipes";
import { getSessionProfile } from "@/lib/supabase/server";

/** Mis decks (RF-51): tantos como permita el plan (RF-154), y las recetas que he publicado (RF-86). */
export default async function DecksPage() {
  const { supabase, user } = await getSessionProfile();
  const [decks, recipes, limit] = user
    ? await Promise.all([loadDeckSummaries(supabase, user.id), loadAuthorRecipes(supabase, user.id), loadDeckLimit(supabase)])
    : [[], [], 3];
  const full = limit !== null && decks.length >= limit;

  return (
    <>
      <PageHeader title="Mis decks" />
      <div className="flex flex-col gap-3">
        <DecksTabs active="decks" />
        {decks.length === 0 ? (
          <Empty icon={Layers} title="Aún no tienes decks">
            Crea uno, añade cartas desde el buscador y la app te dirá si es legal con la banlist TCG.
            {limit === null ? "Tu plan no tiene límite de decks." : `Tu plan permite ${limit}.`}
          </Empty>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {decks.map((d) => <li key={d.id}><DeckSummaryCard deck={d} /></li>)}
            </ul>
            <p className="text-sm text-mute">
              {limit === null
                ? `${decks.length} decks · sin límite con tu plan.`
                : full
                  ? `Tienes ${decks.length} de ${limit} decks. Borra uno o mejora tu plan para crear otro.`
                  : `${decks.length} de ${limit} decks.`}
            </p>
            {full && (
              <Link href="/perfil/plan" className={`${linkClass} -mt-2 self-start`}>
                <BadgeCheck aria-hidden className="size-4" /> Ver planes con más decks
              </Link>
            )}
          </>
        )}
        {recipes.length > 0 && (
          <section aria-labelledby="mis-recetas" className="mt-3 flex flex-col gap-2">
            <h2 id="mis-recetas" className="font-display text-lg font-bold">Mis recetas</h2>
            <ul className="flex flex-col gap-2">
              {recipes.map((r) => <li key={r.id}><RecipeSummaryCard recipe={r} /></li>)}
            </ul>
          </section>
        )}
      </div>
      {!full && <Fab href="/decks/nuevo" label="Nuevo deck" icon={Plus} />}
    </>
  );
}
