import { notFound } from "next/navigation";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadPlayerProfile } from "@/lib/profile";
import { loadProfileExtras } from "@/lib/social";
import { getSessionProfile } from "@/lib/supabase/server";

/** Mi perfil: la misma vista que ven los demás (RF-08), con el botón de editar. */
export default async function PerfilPage() {
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { id: user!.id });
  if (!data) notFound();
  const extras = await loadProfileExtras(supabase, user!.id, user!.id, data.decks.map((d) => d.id));
  return <PlayerProfile data={data} isOwn extras={extras} />;
}
