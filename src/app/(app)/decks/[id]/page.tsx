import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { loadDeck } from "@/lib/decks";
import { getSessionProfile } from "@/lib/supabase/server";
import { DeckEditor } from "./DeckEditor";

/** Un deck (RF-52 a RF-57): su dueño lo edita; los demás lo ven en solo lectura. */
export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const deck = await loadDeck(supabase, id);
  if (!deck) notFound();
  return (
    <>
      <PageHeader title={deck.name} />
      <DeckEditor deck={deck} editable={deck.owner_id === user?.id} />
    </>
  );
}
