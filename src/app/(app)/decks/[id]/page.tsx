import { notFound } from "next/navigation";
import { DeckCover } from "@/components/DeckCover";
import { loadArchetypes, loadDeck } from "@/lib/decks";
import { getSessionProfile } from "@/lib/supabase/server";
import { DeckEditor } from "./DeckEditor";

/** Un deck (RF-52 a RF-57): su dueño lo edita; los demás lo ven en solo lectura. */
export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const deck = await loadDeck(supabase, id);
  if (!deck) notFound();
  const editable = deck.owner_id === user?.id;
  const archetypes = editable ? await loadArchetypes(supabase) : [];
  return (
    <div className="flex flex-col gap-5">
      <DeckCover deck={deck} owner={deck.owner.alias} editable={editable} />
      <DeckEditor deck={deck} editable={editable} archetypes={archetypes} />
    </div>
  );
}
