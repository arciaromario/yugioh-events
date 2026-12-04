import { notFound, redirect } from "next/navigation";
import { LegalityPanel } from "@/components/DeckSummaryCard";
import { loadDeck } from "@/lib/decks";
import { loadDeckRecipe } from "@/lib/recipes";
import { getSessionProfile } from "@/lib/supabase/server";
import { publishRecipe } from "../../../recetas/actions";
import { PublishForm } from "./PublishForm";

/**
 * Publicar un deck como receta o publicar sus cambios (RF-86). Si cambiaron las cartas
 * se crea una versión nueva; si no, solo se actualizan el título, la guía y las etiquetas.
 */
export default async function PublishRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const deck = await loadDeck(supabase, id);
  if (!deck) notFound();
  if (deck.owner_id !== user?.id) redirect(`/decks/${id}`);
  const recipe = await loadDeckRecipe(supabase, id);
  const l = deck.legality;
  const sizeOk = l.main >= 40 && l.main <= 60 && l.extra <= 15 && l.side <= 15;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-bold text-balance">
        {recipe ? `Publicar cambios de «${recipe.title}»` : `Publicar «${deck.name}» como receta`}
      </h1>
      <p className="text-sm text-mute">
        {recipe
          ? `Ahora está en la v${recipe.version}. Si cambiaste cartas en el deck, se publicará la v${recipe.version + 1} y se guardará el historial; si no, solo se actualizan los textos.`
          : "Cualquier jugador podrá verla, copiarla a sus decks y votarla. Las cartas se guardan tal como están ahora; cuando cambies el deck, vuelve aquí para publicar una versión nueva."}
      </p>
      {sizeOk ? (
        !l.legal && <LegalityPanel legality={l} />
      ) : (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-sm">
          Para publicarlo, el deck necesita entre 40 y 60 cartas en el Main y como mucho 15 en el Extra y 15 en el Side.
          Ahora tiene {l.main} en el Main, {l.extra} en el Extra y {l.side} en el Side.
        </p>
      )}
      <PublishForm
        action={publishRecipe.bind(null, deck.id)}
        initial={{
          title: recipe?.title ?? deck.name,
          guide: recipe?.guide ?? deck.description ?? "",
          archetype: recipe?.archetype ?? "",
          tags: recipe?.tags ?? [],
        }}
        cta={recipe ? (recipe.unpublished_at ? "Publicar de nuevo" : "Publicar cambios") : "Publicar receta"}
      />
    </div>
  );
}
