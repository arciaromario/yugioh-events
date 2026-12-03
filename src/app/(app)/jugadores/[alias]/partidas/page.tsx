import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { HistoryRow } from "@/components/HistoryRow";
import { Empty, PageHeader, buttonClass } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import { loadMatchHistory, type HistoryMatch } from "@/lib/history";
import { getSessionProfile } from "@/lib/supabase/server";

/** Historial completo de partidas de un jugador, paginado (RF-40). */
export default async function PartidasPage({ params, searchParams }: {
  params: Promise<{ alias: string }>;
  searchParams: Promise<{ pagina?: string }>;
}) {
  const { alias } = await params;
  const { pagina } = await searchParams;
  const { supabase } = await getSessionProfile();
  const { data: player } = await supabase.from("profiles").select("id, alias, avatar_url")
    .ilike("alias", decodeURIComponent(alias)).maybeSingle();
  if (!player) notFound();

  const page = Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1);
  const { matches, total, pages } = await loadMatchHistory(supabase, player.id, page);
  const base = `/jugadores/${encodeURIComponent(player.alias)}/partidas`;

  // Agrupa las partidas consecutivas del mismo torneo (o los duelos amistosos seguidos) bajo un encabezado.
  const groups: { id: string | null; name: string; date: string; matches: HistoryMatch[] }[] = [];
  for (const m of matches) {
    const last = groups.at(-1);
    if (last && last.id === m.tournamentId) last.matches.push(m);
    else groups.push({ id: m.tournamentId, name: m.tournamentId ? m.tournament : "Duelos amistosos", date: m.playedAt, matches: [m] });
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={`Partidas de ${player.alias}`} />
      <Link href={`/jugadores/${encodeURIComponent(player.alias)}`} className="flex items-center gap-3">
        <Avatar alias={player.alias} url={player.avatar_url} size={44} />
        <span>
          <span className="block font-display text-xl font-bold">{player.alias}</span>
          <span className="text-sm text-mute">{total} {total === 1 ? "partida" : "partidas"} confirmadas</span>
        </span>
      </Link>

      {matches.length === 0 ? (
        <Empty>Todavía no hay partidas confirmadas.</Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={`${g.id}-${g.matches[0].id}`} aria-label={g.name} className="flex flex-col gap-1">
              <h2 className="flex items-baseline justify-between gap-3">
                {g.id ? (
                  <Link href={`/torneos/${g.id}`} className="inline-flex min-h-11 min-w-0 items-center truncate font-display text-lg font-bold hover:underline">{g.name}</Link>
                ) : (
                  <span className="inline-flex min-h-11 min-w-0 items-center truncate font-display text-lg font-bold">{g.name}</span>
                )}
                <span className="shrink-0 text-sm text-mute">{formatDate(g.date)}</span>
              </h2>
              <ol className="divide-y divide-line border-y border-line">
                {g.matches.map((m) => <HistoryRow key={m.id} m={m} inGroup />)}
              </ol>
            </section>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Páginas del historial" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={`${base}?pagina=${page - 1}`} className={`${buttonClass("secondary")} px-3 text-sm`}>
              <ChevronLeft aria-hidden className="size-4" /> Más recientes
            </Link>
          ) : <span />}
          <span className="text-sm text-mute tabular-nums">Página {page} de {pages}</span>
          {page < pages ? (
            <Link href={`${base}?pagina=${page + 1}`} className={`${buttonClass("secondary")} px-3 text-sm`}>
              Anteriores <ChevronRight aria-hidden className="size-4" />
            </Link>
          ) : <span />}
        </nav>
      )}
    </div>
  );
}
