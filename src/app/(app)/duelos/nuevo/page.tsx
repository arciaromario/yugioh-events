import { PageHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { ChallengeForm } from "./ChallengeForm";

/** Retar a otro jugador (RF-79). Con ?rival=<alias> llega con el rival elegido. */
export default async function NuevoRetoPage({ searchParams }: { searchParams: Promise<{ rival?: string }> }) {
  const { rival } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  const [{ data: players }, { data: decks }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("id, alias, elo").eq("is_active", true).neq("id", user!.id).order("alias"),
    supabase.from("decks").select("id, name").eq("owner_id", user!.id).order("updated_at", { ascending: false }),
    supabase.from("app_settings").select("duel_weekly_cap, challenge_ttl_hours").maybeSingle(),
  ]);
  const list = players ?? [];
  const initial = rival ? list.find((p) => p.alias.toLowerCase() === rival.toLowerCase())?.id ?? null : null;

  return (
    <>
      <PageHeader title="Retar a un duelo" />
      <p className="mb-5 text-sm text-mute">Cuenta para el Elo como una partida de torneo. Cuando terminéis, uno pone el resultado y el otro lo confirma.</p>
      <ChallengeForm players={list} decks={decks ?? []} initialRival={initial}
        cap={settings?.duel_weekly_cap ?? 3} ttlHours={settings?.challenge_ttl_hours ?? 48} />
    </>
  );
}
