import { Gamepad2, Swords } from "lucide-react";
import Link from "next/link";
import { Card, Empty, PageHeader, buttonClass, linkClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { MatchActions } from "./MatchActions";

interface MatchRow {
  id: string; table_number: number; status: "pending" | "reported" | "confirmed" | "disputed";
  player1_id: string; player2_id: string | null; player1_games: number | null; player2_games: number | null;
  reported_by: string | null;
  rounds: { number: number; phase: "swiss" | "top" };
  tournaments: { name: string; best_of: 1 | 3 };
  p1: { alias: string; elo: number }; p2: { alias: string; elo: number } | null;
}

export default async function MiPartidaPage() {
  const { supabase, user } = await getSessionProfile();
  const { data } = await supabase
    .from("matches")
    .select(`id, table_number, status, player1_id, player2_id, player1_games, player2_games, reported_by,
      rounds(number, phase), tournaments(name, best_of),
      p1:profiles!matches_player1_id_fkey(alias, elo), p2:profiles!matches_player2_id_fkey(alias, elo)`)
    .or(`player1_id.eq.${user!.id},player2_id.eq.${user!.id}`)
    .in("status", ["pending", "reported", "disputed"])
    .not("tournament_id", "is", null) // los duelos amistosos van en /duelos
    .order("created_at", { ascending: false })
    .limit(1);
  const m = (data?.[0] ?? null) as unknown as MatchRow | null;

  if (!m) {
    return (
      <>
        <PageHeader title="Mi partida" />
        <Empty
          icon={Swords}
          title="Sin partida en juego"
          action={<Link href="/torneos" className={linkClass}>Ver torneos</Link>}
        >
          Cuando empiece una ronda de un torneo en el que estés inscrito, aquí verás tu mesa, tu rival y podrás reportar el resultado.
        </Empty>
      </>
    );
  }

  // ¿Hay un gestor con dos móviles abierto en esta mesa? (RF-110)
  const { data: session } = m.status === "pending" && m.player2_id
    ? await supabase.from("duel_sessions").select("started_by").eq("match_id", m.id).maybeSingle()
    : { data: null };

  const iAmP1 = m.player1_id === user!.id;
  const rival = iAmP1 ? m.p2 : m.p1;
  const mine = iAmP1 ? m.player1_games : m.player2_games;
  const theirs = iAmP1 ? m.player2_games : m.player1_games;

  return (
    <>
      <PageHeader title="Mi partida" />
      <Card>
        <p className="text-sm text-mute">
          {m.tournaments.name} · {m.rounds.phase === "top" ? "Top cut" : `Ronda ${m.rounds.number}`} · Mesa {m.table_number}
        </p>
        {rival ? (
          <p className="mt-3 font-display text-3xl font-bold leading-tight">
            vs {rival.alias} <span className="text-lg font-medium tabular-nums text-mute">{rival.elo}</span>
          </p>
        ) : (
          <p className="mt-3 font-display text-3xl font-bold">Bye: victoria 2-0</p>
        )}
      </Card>
      {rival && m.status === "pending" && (
        <div className="mt-4 flex flex-col gap-2">
          <Link href="/mi-partida/jugar" className={buttonClass()}>
            <Gamepad2 aria-hidden className="size-5" /> {session ? "Unirte al gestor" : "Jugar con el gestor"}
          </Link>
          <p className="text-sm text-mute">
            {session
              ? session.started_by === user!.id ? "Abriste el gestor: cada uno en su móvil." : `${rival.alias} abrió el gestor: únete desde tu móvil.`
              : "Lleva los LP, la moneda, el dado y el tiempo en la app. Es opcional: si ya habéis jugado, reporta el resultado abajo."}
          </p>
        </div>
      )}
      {rival && (
        <MatchActions
          matchId={m.id}
          status={m.status}
          bestOf={m.tournaments.best_of}
          phase={m.rounds.phase === "top" ? "top" : "swiss"}
          reportedByMe={m.reported_by === user!.id}
          reported={m.status === "reported" ? { mine: mine ?? 0, theirs: theirs ?? 0 } : null}
        />
      )}
    </>
  );
}
