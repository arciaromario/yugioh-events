import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { MAX_DECKS, loadArchetypes } from "@/lib/decks";
import { getSessionProfile } from "@/lib/supabase/server";
import { createDeck } from "../actions";
import { DeckForm } from "../DeckForm";

/** Nuevo deck (RF-51). Si ya tienes el máximo, vuelve a la lista. */
export default async function NuevoDeckPage() {
  const { supabase, user } = await getSessionProfile();
  const { count } = await supabase.from("decks").select("id", { count: "exact", head: true }).eq("owner_id", user!.id);
  if ((count ?? 0) >= MAX_DECKS) redirect("/decks");
  const archetypes = await loadArchetypes(supabase);
  return (
    <>
      <PageHeader title="Nuevo deck" />
      <p className="mb-4 text-sm text-mute">Elige la carta que será su portada. El deck empieza vacío; después añades las cartas desde su pantalla o desde el buscador.</p>
      <DeckForm action={createDeck} cta="Crear deck" cover={null} archetypes={archetypes} />
    </>
  );
}
