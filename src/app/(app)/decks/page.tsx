import { Layers, Plus } from "lucide-react";
import { DeckSummaryCard } from "@/components/DeckSummaryCard";
import { Fab } from "@/components/Fab";
import { Empty, PageHeader } from "@/components/ui";
import { MAX_DECKS, loadDeckSummaries } from "@/lib/decks";
import { getSessionProfile } from "@/lib/supabase/server";

/** Mis decks (RF-51): hasta 3 por jugador. */
export default async function DecksPage() {
  const { supabase, user } = await getSessionProfile();
  const decks = user ? await loadDeckSummaries(supabase, user.id) : [];
  const full = decks.length >= MAX_DECKS;

  return (
    <>
      <PageHeader title="Mis decks" />
      <div className="flex flex-col gap-3">
        {decks.length === 0 ? (
          <Empty icon={Layers} title="Aún no tienes decks">
            Crea uno, añade cartas desde el buscador y la app te dirá si es legal con la banlist TCG.
            Puedes tener hasta {MAX_DECKS}.
          </Empty>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {decks.map((d) => <li key={d.id}><DeckSummaryCard deck={d} /></li>)}
            </ul>
            <p className="text-sm text-mute">
              {full
                ? `Tienes ${MAX_DECKS} de ${MAX_DECKS} decks. Borra uno para crear otro.`
                : `${decks.length} de ${MAX_DECKS} decks.`}
            </p>
          </>
        )}
      </div>
      {!full && <Fab href="/decks/nuevo" label="Nuevo deck" icon={Plus} />}
    </>
  );
}
