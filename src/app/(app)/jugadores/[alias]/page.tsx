import { Swords } from "lucide-react";
import { notFound } from "next/navigation";
import { Fab } from "@/components/Fab";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadCollectionSummary } from "@/lib/collection";
import { loadHeadToHead } from "@/lib/history";
import { loadPlayerProfile } from "@/lib/profile";
import { loadBadges } from "@/lib/plans";
import { loadPlayerPosts } from "@/lib/posts";
import { loadProfileExtras } from "@/lib/social";
import { getSessionProfile } from "@/lib/supabase/server";

/** Perfil público de cualquier jugador (RF-08), con estadísticas, insignias y social (RF-93 a RF-98). */
export default async function JugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { alias: decodeURIComponent(alias) });
  if (!data) notFound();
  const isOwn = data.profile.id === user?.id;
  // La carpeta solo entre jugadores: un admin no juega (ni el que mira ni el mirado).
  const showFolder = !!user && profile?.role !== "admin" && data.profile.role !== "admin";
  const [h2h, extras, collection, posts, badges] = await Promise.all([
    !isOwn && user ? loadHeadToHead(supabase, user.id, data.profile.id) : null,
    loadProfileExtras(supabase, data.profile.id, user?.id ?? null, data.decks.map((d) => d.id)),
    showFolder ? loadCollectionSummary(supabase, data.profile.id) : null,
    loadPlayerPosts(supabase, data.profile.id),
    loadBadges(supabase, [data.profile.id]),
  ]);

  return (
    <>
      <PlayerProfile data={data} isOwn={isOwn} h2h={h2h} extras={{ ...extras, collection }} posts={posts} badge={badges.get(data.profile.id)} />
      {/* Retar es la acción principal del perfil de otro jugador (RF-79). */}
      {!isOwn && data.profile.is_active && !extras.social.iBlocked && (
        <Fab href={`/duelos/nuevo?rival=${encodeURIComponent(data.profile.alias)}`} label="Retar" icon={Swords} />
      )}
    </>
  );
}
