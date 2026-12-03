import { notFound, redirect } from "next/navigation";
import { loadDuel } from "@/lib/duels";
import { getSessionProfile } from "@/lib/supabase/server";
import { DuelManager } from "../../gestor/DuelManager";
import type { DuelEventRow } from "../../gestor/useManagerLog";

export const metadata = { title: "Gestor de duelo" };

/** Gestor de un duelo aceptado y sin resultado (RF-101 a RF-108). Solo para sus dos jugadores. */
export default async function PlayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const d = await loadDuel(supabase, id);
  if (!d) notFound();
  const me = user!.id;
  if (!d.to || !d.match || (me !== d.from.id && me !== d.to.id) || d.match.status !== "pending") redirect(`/duelos/${id}`);

  const matchId = d.match.id;
  const [{ data: session }, { data: events }] = await Promise.all([
    supabase.from("duel_sessions").select("starting_lp").eq("match_id", matchId).maybeSingle(),
    supabase.from("duel_events").select("id, author_id, kind, payload, created_at").eq("match_id", matchId).order("id"),
  ]);

  return (
    <DuelManager
      duel={{
        kind: "duel",
        back: `/duelos/${d.id}`,
        matchId,
        bestOf: d.bestOf,
        players: [{ id: d.from.id, alias: d.from.alias }, { id: d.to.id, alias: d.to.alias }],
        me: me === d.from.id ? 0 : 1,
      }}
      session={session ? { startingLp: session.starting_lp } : null}
      initialEvents={(events ?? []) as DuelEventRow[]}
    />
  );
}
