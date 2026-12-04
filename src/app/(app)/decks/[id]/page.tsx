import { notFound } from "next/navigation";
import { DeckCover } from "@/components/DeckCover";
import { RecordLine } from "@/components/RecordLine";
import { loadArchetypes, loadDeck } from "@/lib/decks";
import { loadDeckRecipe } from "@/lib/recipes";
import { loadDeckRecords } from "@/lib/social";
import { getSessionProfile } from "@/lib/supabase/server";
import { DeckEditor } from "./DeckEditor";
import { RecipeBox } from "./RecipeBox";

/** Un deck (RF-52 a RF-57, RF-86, RF-89): su dueño lo edita; los demás lo ven en solo lectura. */
export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const deck = await loadDeck(supabase, id);
  if (!deck) notFound();
  const editable = deck.owner_id === user?.id;
  const [archetypes, recipe, fork, records] = await Promise.all([
    editable ? loadArchetypes(supabase) : [],
    loadDeckRecipe(supabase, deck.id),
    supabase.from("decks").select("forked_version, recipe:recipes!decks_forked_from_recipe_fkey(id, title)").eq("id", deck.id).maybeSingle()
      .then(({ data }) => data as unknown as { forked_version: number | null; recipe: { id: string; title: string } | null } | null),
    loadDeckRecords(supabase, [deck.id]),
  ]);
  const forkedFrom = fork?.recipe && fork.forked_version ? { ...fork.recipe, version: fork.forked_version } : null;
  return (
    <div className="flex flex-col gap-5">
      <DeckCover deck={deck} owner={deck.owner.alias} editable={editable} />
      <RecordLine
        record={records.get(deck.id) ?? null}
        empty={editable ? "Aún sin partidas. Elige este deck al retar o al inscribirte en un torneo y aquí verás su récord." : "Aún sin partidas registradas con este deck."}
      />
      <RecipeBox deckId={deck.id} editable={editable} recipe={recipe} forkedFrom={forkedFrom} />
      <DeckEditor deck={deck} editable={editable} archetypes={archetypes} />
    </div>
  );
}
