import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { DuelSummaryCard } from "@/components/DuelSummaryCard";
import { HistoryRow } from "@/components/HistoryRow";
import { Empty, PageHeader, buttonClass, inputClass } from "@/components/ui";
import { loadSummaries } from "@/lib/duelSummaries";
import { formatDate } from "@/lib/datetime";
import { loadHeadToHead } from "@/lib/history";
import { getSessionProfile } from "@/lib/supabase/server";

type P = { id: string; alias: string; avatar_url: string | null };

/** Cara a cara entre dos jugadores: balance y todas sus partidas (RF-41). */
export default async function CaraACaraPage({ params, searchParams }: {
  params: Promise<{ alias: string }>;
  searchParams: Promise<{ con?: string }>;
}) {
  const { alias } = await params;
  const { con } = await searchParams;
  const { supabase, profile: me } = await getSessionProfile();
  const { data: players } = await supabase.from("profiles").select("id, alias, avatar_url").eq("is_active", true).neq("role", "admin").order("alias");
  const all = (players ?? []) as P[];
  const a = all.find((p) => p.alias.toLowerCase() === decodeURIComponent(alias).toLowerCase());
  if (!a) notFound();

  // Rival: el elegido en el selector o, si miras a otro jugador, tú.
  const b = con
    ? all.find((p) => p.alias.toLowerCase() === con.toLowerCase())
    : me && me.id !== a.id ? all.find((p) => p.id === me.id) : undefined;
  const h2h = b && b.id !== a.id ? await loadHeadToHead(supabase, a.id, b.id) : null;
  const played = h2h ? h2h.wins + h2h.draws + h2h.losses : 0;
  // Los tres últimos duelos jugados con el gestor (RF-109).
  const summaries = h2h ? await loadSummaries(supabase, h2h.matches.map((m) => m.id)) : new Map();
  const withSummary = h2h ? h2h.matches.filter((m) => summaries.has(m.id)).slice(0, 3) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={b ? `Cara a cara: ${a.alias} contra ${b.alias}` : `Cara a cara de ${a.alias}`} />

      <form method="get" className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-semibold">
          {a.alias} contra
          <select name="con" defaultValue={b?.alias ?? ""} className={inputClass} required>
            <option value="" disabled>Elige un jugador…</option>
            {all.filter((p) => p.id !== a.id).map((p) => <option key={p.id} value={p.alias}>{p.alias}</option>)}
          </select>
        </label>
        <button className={`${buttonClass("secondary")} shrink-0`}>Comparar</button>
      </form>

      {b && h2h && (
        <>
          <section aria-label="Balance" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
            <Side p={a} wins={h2h.wins} />
            {h2h.draws > 0 ? (
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-mute">{h2h.draws}</p>
                <p className="text-xs text-mute">{h2h.draws === 1 ? "empate" : "empates"}</p>
              </div>
            ) : (
              <p aria-hidden className="font-display text-2xl font-bold text-mute">–</p>
            )}
            <Side p={b} wins={h2h.losses} />
          </section>

          {played > 0 ? (
            <>
              <div className="flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                <i className="bg-brand" style={{ width: `${(h2h.wins / played) * 100}%` }} />
                <i className="bg-gold" style={{ width: `${(h2h.draws / played) * 100}%` }} />
                <i className="bg-danger-solid" style={{ width: `${(h2h.losses / played) * 100}%` }} />
              </div>
              <p className="-mt-3 text-center text-sm text-mute">
                {played} {played === 1 ? "partida" : "partidas"} · juegos {h2h.gamesFor}-{h2h.gamesAgainst}
                {" · "}
                <span className={`font-semibold tabular-nums ${h2h.eloDiff > 0 ? "text-ok" : h2h.eloDiff < 0 ? "text-danger" : ""}`}>
                  {h2h.eloDiff > 0 ? "+" : h2h.eloDiff < 0 ? "−" : "±"}{Math.abs(h2h.eloDiff)}
                </span> de Elo para {a.alias}
              </p>
              <section aria-labelledby="sec-h2h" className="flex flex-col gap-2">
                <h2 id="sec-h2h" className="font-display text-lg font-bold">Partidas entre ellos</h2>
                <p className="-mt-1 text-xs text-mute">Resultados vistos desde {a.alias}.</p>
                <ol className="divide-y divide-line border-y border-line">
                  {h2h.matches.map((m) => <HistoryRow key={m.id} m={m} showRival={false} />)}
                </ol>
              </section>
              {withSummary.map((m) => {
                const st = summaries.get(m.id)!;
                const names: [string, string] = st.player1Id === a.id ? [a.alias, b.alias] : [b.alias, a.alias];
                return <DuelSummaryCard key={m.id} summary={st.summary} names={names}
                  title={`${m.tournamentId ? m.tournament : "Duelo"} del ${formatDate(m.playedAt)}`} />;
              })}
            </>
          ) : (
            <Empty>{a.alias} y {b.alias} todavía no se han enfrentado.</Empty>
          )}
        </>
      )}
    </div>
  );
}

function Side({ p, wins }: { p: P; wins: number }) {
  return (
    <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className="flex min-w-0 flex-col items-center gap-2">
      <Avatar alias={p.alias} url={p.avatar_url} size={64} />
      <span className="max-w-full truncate font-semibold">{p.alias}</span>
      <span className="font-display text-4xl font-bold tabular-nums">{wins}</span>
      <span className="-mt-2 text-xs text-mute">{wins === 1 ? "victoria" : "victorias"}</span>
    </Link>
  );
}
