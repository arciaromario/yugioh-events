import { notFound } from "next/navigation";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadCollectionSummary } from "@/lib/collection";
import { loadPlayerProfile } from "@/lib/profile";
import { loadBadges } from "@/lib/plans";
import { loadPlayerPosts } from "@/lib/posts";
import { loadProfileExtras } from "@/lib/social";
import { getSessionProfile } from "@/lib/supabase/server";

/** Mi perfil: la misma vista que ven los demás (RF-08), con el botón de editar. */
export default async function PerfilPage() {
  const { supabase, user, profile } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { id: user!.id });
  if (!data) notFound();
  const [extras, collection, posts, badges] = await Promise.all([
    loadProfileExtras(supabase, user!.id, user!.id, data.decks.map((d) => d.id)),
    profile?.role === "admin" ? null : loadCollectionSummary(supabase, user!.id),
    loadPlayerPosts(supabase, user!.id),
    loadBadges(supabase, [user!.id]),
  ]);
  return <PlayerProfile data={data} isOwn extras={{ ...extras, collection }} posts={posts} badge={badges.get(user!.id)} />;
}
