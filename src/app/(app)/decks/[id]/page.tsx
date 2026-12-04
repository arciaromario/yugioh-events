import { notFound } from "next/navigation";
import { DeckCover } from "@/components/DeckCover";
import { loadArchetypes, loadDeck } from "@/lib/decks";
import { loadDeckRecipe } from "@/lib/recipes";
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
  const [archetypes, recipe, fork] = await Promise.all([
    editable ? loadArchetypes(supabase) : [],
    loadDeckRecipe(supabase, deck.id),
    supabase.from("decks").select("forked_version, recipe:recipes!decks_forked_from_recipe_fkey(id, title)").eq("id", deck.id).maybeSingle()
      .then(({ data }) => data as unknown as { forked_version: number | null; recipe: { id: string; title: string } | null } | null),
  ]);
  const forkedFrom = fork?.recipe && fork.forked_version ? { ...fork.recipe, version: fork.forked_version } : null;
  return (
    <div className="flex flex-col gap-5">
      <DeckCover deck={deck} owner={deck.owner.alias} editable={editable} />
      <RecipeBox deckId={deck.id} editable={editable} recipe={recipe} forkedFrom={forkedFrom} />
      <DeckEditor deck={deck} editable={editable} archetypes={archetypes} />
    </div>
  );
}
