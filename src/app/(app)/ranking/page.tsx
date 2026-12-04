import { TrendingDown, TrendingUp, Trophy, UsersRound } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { TabBar } from "@/components/TabBar";
import { Empty, PageHeader, linkClass } from "@/components/ui";
import { PlanBadge } from "@/components/PlanBadge";
import { formatDate } from "@/lib/datetime";
import { loadBadges, type PlanBadges } from "@/lib/plans";
import { loadHistoricRanking, loadSeasonRanking, type RankingRow, type Season } from "@/lib/ranking";
import { getSessionProfile } from "@/lib/supabase/server";

/** Ranking Elo: histórico o por temporada (RF-37, RF-38). */
export default async function RankingPage({ searchParams }: { searchParams: Promise<{ temporada?: string }> }) {
  const { temporada } = await searchParams;
  const { supabase } = await getSessionProfile();
  const { data: seasonData } = await supabase.from("seasons").select("id, name, starts_on, ends_on").order("starts_on", { ascending: false });
  const seasons = (seasonData ?? []) as Season[];
  const season = seasons.find((s) => s.id === temporada);
  const rows = season ? await loadSeasonRanking(supabase, season) : await loadHistoricRanking(supabase);
  const badges = await loadBadges(supabase, rows.map((r) => r.player.id));

  const tabs = [
    { key: "historico", label: "Histórico", href: "/ranking" },
    ...seasons.map((s) => ({ key: s.id, label: s.name, href: `/ranking?temporada=${s.id}` })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Ranking"
        action={<Link href="/jugadores" className={linkClass}><UsersRound aria-hidden className="size-4" /> Jugadores</Link>}
      />
      {seasons.length > 0 && <TabBar label="Periodo del ranking" tabs={tabs} active={season?.id ?? "historico"} />}
      <p className="-mt-1 text-sm text-mute">
        {season
          ? `${formatDate(season.starts_on + "T12:00:00Z")} – ${formatDate(season.ends_on + "T12:00:00Z")}. Todos empiezan en 1500 y cuentan solo las partidas de la temporada.`
          : "Elo de siempre. Debajo de cada Elo, lo que subió o bajó en su último torneo."}
      </p>

      {rows.length === 0 ? (
        <Empty>{season ? "Nadie tiene todavía las partidas mínimas en esta temporada." : "Aún nadie tiene las partidas mínimas para entrar al ranking."}</Empty>
      ) : (
        <ol className="divide-y divide-line rounded-xl border border-line">
          {rows.map((r) => <Row key={r.player.id} r={r} badges={badges} />)}
        </ol>
      )}
    </div>
  );
}

function Row({ r, badges }: { r: RankingRow; badges: PlanBadges }) {
  const rate = Math.round((r.wins / Math.max(1, r.matches)) * 100);
  return (
    <li>
      <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`}
        className="grid min-h-16 grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-card">
        <span className={`font-display text-lg font-bold tabular-nums ${r.position <= 3 ? "text-gold" : "text-mute"}`}>{r.position}</span>
        <Avatar alias={r.player.alias} url={r.player.avatar_url} />
        <span className="min-w-0">
          <span className="flex items-center gap-1 font-semibold"><span className="truncate">{r.player.alias}</span><PlanBadge badge={badges.get(r.player.id)} /></span>
          <span className="flex flex-wrap gap-x-2 text-xs text-mute">
            <span className="whitespace-nowrap">{r.matches} partidas</span>
            <span className="whitespace-nowrap">{rate}% victorias</span>
            {r.titles > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Trophy aria-hidden className="size-3.5 text-gold" />
                {r.titles} {r.titles === 1 ? "título" : "títulos"}
              </span>
            )}
          </span>
        </span>
        <span className="text-right">
          <span className="block font-display text-xl font-bold tabular-nums">{r.elo}</span>
          {r.lastDelta !== null && r.lastDelta !== 0 && (
            <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${r.lastDelta > 0 ? "text-ok" : "text-danger"}`}>
              {r.lastDelta > 0 ? <TrendingUp aria-hidden className="size-3.5" /> : <TrendingDown aria-hidden className="size-3.5" />}
              <span className="sr-only">En su último torneo: </span>
              {r.lastDelta > 0 ? "+" : "−"}{Math.abs(r.lastDelta)}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
