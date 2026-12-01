import { notFound } from "next/navigation";
import { PlayerProfile } from "@/components/PlayerProfile";
import { loadPlayerProfile } from "@/lib/profile";
import { getSessionProfile } from "@/lib/supabase/server";

/** My profile: the same view others see (RF-08), with the edit button. */
export default async function PerfilPage() {
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { id: user!.id });
  if (!data) notFound();
  return <PlayerProfile data={data} isOwn />;
}
