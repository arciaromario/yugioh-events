import { Calculator, ChevronRight, Megaphone, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { Fab } from "@/components/Fab";
import { Empty, PageHeader } from "@/components/ui";
import { NEEDS_ME } from "@/lib/domain/duels";
import { loadMyDuels, loadOpenChallenges } from "@/lib/duels";
import { getSessionProfile } from "@/lib/supabase/server";
import { DuelRow } from "./DuelRow";

/**
 * Pantalla Jugar: la partida de torneo en curso (si hay) y los duelos amistosos
 * (RF-81). Primero lo que te pide algo, luego lo que espera a otro y al final lo cerrado.
 */
export default async function DuelosPage() {
  const { supabase, user, profile } = await getSessionProfile();
  const me = user!.id;
  const [duels, openOnes, { data: tm }] = await Promise.all([
    loadMyDuels(supabase, me),
    loadOpenChallenges(supabase, me, profile?.elo ?? 0),
    supabase.from("matches")
      .select("id, tournaments!inner(name), rounds(number, phase), p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias), player1_id")
      .or(`player1_id.eq.${me},player2_id.eq.${me}`)
      .in("status", ["pending", "reported", "disputed"])
      .not("tournament_id", "is", null)
      .order("created_at", { ascending: false }).limit(1),
  ]);
  const tournamentMatch = (tm?.[0] ?? null) as unknown as {
    tournaments: { name: string }; rounds: { number: number; phase: "swiss" | "top" };
    p1: { alias: string }; p2: { alias: string } | null; player1_id: string;
  } | null;

  const todo = duels.filter((d) => NEEDS_ME.includes(d.phase))
    .sort((a, b) => NEEDS_ME.indexOf(a.phase) - NEEDS_ME.indexOf(b.phase));
  const waiting = duels.filter((d) => ["sent", "waiting", "disputed"].includes(d.phase));
  const closed = duels.filter((d) => ["done", "declined", "cancelled", "expired"].includes(d.phase)).slice(0, 15);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Jugar" />

      {tournamentMatch && (
        <Link href="/mi-partida" className="flex min-h-16 items-center gap-3 rounded-xl border border-brand/40 bg-brand-solid/8 px-4 py-3 hover:border-brand">
          <Trophy aria-hidden className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Tienes una partida de torneo</span>
            <span className="block truncate text-sm text-mute">
              {tournamentMatch.tournaments.name} · {tournamentMatch.rounds.phase === "top" ? "Top cut" : `Ronda ${tournamentMatch.rounds.number}`}
              {" · vs "}{(tournamentMatch.player1_id === me ? tournamentMatch.p2?.alias : tournamentMatch.p1.alias) ?? "bye"}
            </span>
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
        </Link>
      )}

      {openOnes.length > 0 && (
        <section aria-labelledby="sec-open" className="flex flex-col gap-1">
          <h2 id="sec-open" className="flex items-center gap-2 font-display text-lg font-bold">
            <Megaphone aria-hidden className="size-5 text-brand" /> Buscan duelo
            <span className="font-sans text-sm font-semibold text-mute tabular-nums">{openOnes.length}</span>
          </h2>
          <ol className="divide-y divide-line border-y border-line">
            {openOnes.map(({ duel, fits }) => <DuelRow key={duel.id} duel={duel} phase="open" me={me} fits={fits} />)}
          </ol>
        </section>
      )}

      {duels.length === 0 ? (
        <Empty icon={Swords} title="Reta a un amigo">
          Los duelos amistosos cuentan para el Elo como una partida de torneo. Elige rival o publica un reto abierto, Bo1 o Bo3, y cuando terminéis ponéis el resultado.
        </Empty>
      ) : (
        <>
          <Section id="todo" title="Te toca" duels={todo} me={me} empty="Nada pendiente por tu parte." />
          {waiting.length > 0 && <Section id="waiting" title="Esperando" duels={waiting} me={me} />}
          {closed.length > 0 && <Section id="closed" title="Últimos duelos" duels={closed} me={me} />}
        </>
      )}

      <Link href="/duelos/calculadora" className="flex min-h-14 items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-brand">
        <Calculator aria-hidden className="size-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Calculadora libre</span>
          <span className="block text-sm text-mute">LP, moneda, dado y tiempo para una partida que no cuenta.</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
      </Link>

      <Fab href="/duelos/nuevo" label="Retar" icon={Swords} />
    </div>
  );
}

function Section({ id, title, duels, me, empty }: {
  id: string; title: string; duels: Awaited<ReturnType<typeof loadMyDuels>>; me: string; empty?: string;
}) {
  return (
    <section aria-labelledby={`sec-${id}`} className="flex flex-col gap-1">
      <h2 id={`sec-${id}`} className="font-display text-lg font-bold">
        {title} {duels.length > 0 && <span className="font-sans text-sm font-semibold text-mute tabular-nums">{duels.length}</span>}
      </h2>
      {duels.length === 0 ? (
        <p className="text-sm text-mute">{empty}</p>
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {duels.map(({ duel, phase }) => <DuelRow key={duel.id} duel={duel} phase={phase} me={me} />)}
        </ol>
      )}
    </section>
  );
}
