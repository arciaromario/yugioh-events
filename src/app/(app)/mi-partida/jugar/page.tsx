import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { DuelManager } from "../../duelos/gestor/DuelManager";
import type { DuelEventRow } from "../../duelos/gestor/useManagerLog";

export const metadata = { title: "Gestor de partida" };

interface Row {
  id: string; table_number: number; status: string; player1_id: string; player2_id: string | null;
  rounds: { number: number; phase: "swiss" | "top" };
  tournaments: { name: string; best_of: 1 | 3; status: string };
  p1: { alias: string }; p2: { alias: string } | null;
}

/** Gestor en tu partida de torneo en juego (RF-110), con las mismas reglas que en un duelo. */
export default async function TournamentPlayPage() {
  const { supabase, user } = await getSessionProfile();
  const me = user!.id;
  const { data } = await supabase
    .from("matches")
    .select(`id, table_number, status, player1_id, player2_id, rounds(number, phase), tournaments(name, best_of, status),
      p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias)`)
    .or(`player1_id.eq.${me},player2_id.eq.${me}`)
    .eq("status", "pending")
    .not("tournament_id", "is", null)
    .not("player2_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  const m = (data?.[0] ?? null) as unknown as Row | null;
  if (!m || !m.p2 || !m.player2_id || !["swiss", "top_cut"].includes(m.tournaments.status)) redirect("/mi-partida");

  const [{ data: session }, { data: events }] = await Promise.all([
    supabase.from("duel_sessions").select("starting_lp").eq("match_id", m.id).maybeSingle(),
    supabase.from("duel_events").select("id, author_id, kind, payload, created_at").eq("match_id", m.id).order("id"),
  ]);
  const round = m.rounds.phase === "top" ? "Top cut" : `Ronda ${m.rounds.number}`;

  return (
    <DuelManager
      duel={{
        kind: "tournament",
        back: "/mi-partida",
        context: `${m.tournaments.name} · ${round} · Mesa ${m.table_number}`,
        matchId: m.id,
        bestOf: m.tournaments.best_of,
        players: [{ id: m.player1_id, alias: m.p1.alias }, { id: m.player2_id, alias: m.p2.alias }],
        me: me === m.player1_id ? 0 : 1,
      }}
      session={session ? { startingLp: session.starting_lp } : null}
      initialEvents={(events ?? []) as DuelEventRow[]}
    />
  );
}
