import { notFound, redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/ui";
import { loadArchetypes, loadCoverCard, loadDeck } from "@/lib/decks";
import { getSessionProfile } from "@/lib/supabase/server";
import { deleteDeck, updateDeck } from "../../actions";
import { DeckForm } from "../../DeckForm";

/** Nombre, descripción y borrado del deck. Solo para su dueño. */
export default async function EditarDeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const deck = await loadDeck(supabase, id);
  if (!deck) notFound();
  if (deck.owner_id !== user?.id) redirect(`/decks/${id}`);
  const [archetypes, cover] = await Promise.all([loadArchetypes(supabase), loadCoverCard(supabase, deck.cover_card_id)]);
  return (
    <>
      <PageHeader title="Editar deck" />
      <div className="flex flex-col gap-8">
        <DeckForm action={updateDeck.bind(null, id)} initial={{ name: deck.name, description: deck.description }} cta="Guardar" cover={cover} archetypes={archetypes} />
        <section aria-labelledby="sec-borrar" className="flex flex-col gap-2 border-t border-line pt-6">
          <h2 id="sec-borrar" className="font-display text-lg font-bold">Borrar el deck</h2>
          <p className="text-sm text-mute">Se borra con todas sus cartas. No se puede deshacer.</p>
          <ActionButton
            label="Borrar deck"
            icon="trash"
            variant="danger-outline"
            action={deleteDeck.bind(null, id)}
            confirm={{ text: `¿Borrar «${deck.name}» y sus ${deck.legality.main + deck.legality.extra + deck.legality.side} cartas?`, cta: "Sí, borrar" }}
          />
        </section>
      </div>
    </>
  );
}
