import { Swords } from "lucide-react";
import { notFound } from "next/navigation";
import { Fab } from "@/components/Fab";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadHeadToHead } from "@/lib/history";
import { loadPlayerProfile } from "@/lib/profile";
import { getSessionProfile } from "@/lib/supabase/server";

/** Perfil público de cualquier jugador (RF-08). */
export default async function JugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { alias: decodeURIComponent(alias) });
  if (!data) notFound();
  const isOwn = data.profile.id === user?.id;
  const h2h = !isOwn && user ? await loadHeadToHead(supabase, user.id, data.profile.id) : null;

  return (
    <>
      <PlayerProfile data={data} isOwn={isOwn} h2h={h2h} />
      {/* Retar es la acción principal del perfil de otro jugador (RF-79). */}
      {!isOwn && data.profile.is_active && (
        <Fab href={`/duelos/nuevo?rival=${encodeURIComponent(data.profile.alias)}`} label="Retar" icon={Swords} />
      )}
    </>
  );
}
