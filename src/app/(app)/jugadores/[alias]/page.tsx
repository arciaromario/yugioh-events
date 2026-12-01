import { notFound } from "next/navigation";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadPlayerProfile } from "@/lib/profile";
import { getSessionProfile } from "@/lib/supabase/server";

/** Perfil público de cualquier jugador (RF-08). */
export default async function JugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { alias: decodeURIComponent(alias) });
  if (!data) notFound();

  return (
    <PlayerProfile data={data} isOwn={data.profile.id === user?.id} back={{ href: "/jugadores", label: "Jugadores" }} />
  );
}
