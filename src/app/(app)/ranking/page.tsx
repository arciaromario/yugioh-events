import { TrendingDown, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { ABOVE_BOTTOM_NAV } from "@/components/nav";
import { PlanBadge } from "@/components/PlanBadge";
import { Empty } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import { loadBadges, type PlanBadges } from "@/lib/plans";
import { loadHistoricRanking, loadSeasonRanking, type RankingRow, type Season } from "@/lib/ranking";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { SeasonSelect } from "./SeasonSelect";
import { SectionTabs } from "./SectionTabs";

/**
 * Ranking Elo, histórico o por temporada (RF-37, RF-38): podio con los tres primeros,
 * la lista desde el cuarto y tu puesto siempre a la vista. Los jugadores, con su buscador
 * y Seguir, están en la otra pestaña de la sección (RF-09).
 */
export default async function RankingPage({ searchParams }: { searchParams: Promise<{ temporada?: string }> }) {
  const { temporada } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  const { data: seasonData } = await supabase.from("seasons").select("id, name, starts_on, ends_on").order("starts_on", { ascending: false });
  const seasons = (seasonData ?? []) as Season[];
  const season = seasons.find((s) => s.id === temporada);
  const [rows, settings] = await Promise.all([
    season ? loadSeasonRanking(supabase, season) : loadHistoricRanking(supabase),
    loadSettings(supabase),
  ]);
  const badges = await loadBadges(supabase, rows.map((r) => r.player.id));
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);
  const mine = rows.find((r) => r.player.id === user?.id);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Ranking</h1>
      <SectionTabs active="ranking" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-mute">
          {season
            ? `${formatDate(season.starts_on + "T12:00:00Z")} – ${formatDate(season.ends_on + "T12:00:00Z")}. Todos empiezan en 1500.`
            : "Elo de siempre, con lo que movió cada uno en su último torneo."}
        </p>
        {seasons.length > 0 && <SeasonSelect seasons={seasons} current={season?.id ?? null} />}
      </div>

      {rows.length === 0 ? (
        <Empty>{season ? "Nadie tiene todavía las partidas mínimas en esta temporada." : "Aún nadie tiene las partidas mínimas para entrar al ranking."}</Empty>
      ) : (
        <>
          <Podium rows={podium} badges={badges} me={user?.id} />
          {rest.length > 0 && (
            <ol start={4} aria-label="Del cuarto en adelante" className="divide-y divide-line rounded-xl border border-line">
              {rest.map((r) => <Row key={r.player.id} r={r} badges={badges} me={r.player.id === user?.id} />)}
            </ol>
          )}
        </>
      )}

      {profile && profile.role !== "admin" && (
        <MyRank row={mine} alias={profile.alias} avatarUrl={profile.avatar_url} season={Boolean(season)}
          missing={Math.max(0, settings.ranking_min_matches - (profile.matches_played ?? 0))} />
      )}
    </div>
  );
}

const METAL = [
  { text: "text-gold", ring: "border-gold/50 bg-gold/10", label: "Primero" },
  { text: "text-silver", ring: "border-silver/50 bg-silver/10", label: "Segundo" },
  { text: "text-bronze", ring: "border-bronze/50 bg-bronze/10", label: "Tercero" },
];

function Delta({ value }: { value: number | null }) {
  if (value === null || value === 0) return null;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${value > 0 ? "text-ok" : "text-danger"}`}>
      {value > 0 ? <TrendingUp aria-hidden className="size-3.5" /> : <TrendingDown aria-hidden className="size-3.5" />}
      <span className="sr-only">En su último torneo: </span>
      {value > 0 ? "+" : "−"}{Math.abs(value)}
    </span>
  );
}

/** Los tres primeros, con el campeón en el centro y más alto. */
function Podium({ rows, badges, me }: { rows: RankingRow[]; badges: PlanBadges; me?: string }) {
  // Orden visual 2.º, 1.º, 3.º; el orden de lectura sigue siendo 1.º, 2.º, 3.º.
  const visual = [1, 0, 2];
  return (
    <ol aria-label="Podio" className="grid grid-cols-3 items-end gap-2">
      {rows.map((r, i) => {
        const m = METAL[i];
        const first = i === 0;
        return (
          <li key={r.player.id} style={{ order: visual.indexOf(i) }}>
            <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 text-center hover:bg-card ${m.ring} ${first ? "pt-5 pb-4" : "pt-3 pb-3"} ${r.player.id === me ? "outline-2 outline-offset-2 outline-brand" : ""}`}>
              <span className={`inline-flex items-center gap-1 font-display text-lg font-bold tabular-nums ${m.text}`}>
                {first && <Trophy aria-hidden className="size-4" />}
                {r.position}.º<span className="sr-only"> ({m.label})</span>
              </span>
              <Avatar alias={r.player.alias} url={r.player.avatar_url} size={first ? 64 : 52} />
              <span className="flex w-full min-w-0 items-center justify-center gap-1 font-semibold">
                <span className="truncate">{r.player.alias}</span>
                <PlanBadge badge={badges.get(r.player.id)} />
              </span>
              <span className={`font-display font-bold tabular-nums ${first ? "text-2xl" : "text-xl"}`}>
                <span className="sr-only">Elo </span>{r.elo}
              </span>
              <span className="min-h-4"><Delta value={r.lastDelta} /></span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ r, badges, me }: { r: RankingRow; badges: PlanBadges; me: boolean }) {
  const rate = Math.round((r.wins / Math.max(1, r.matches)) * 100);
  return (
    <li>
      <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`} aria-current={me ? "true" : undefined}
        className={`grid min-h-14 grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 hover:bg-card ${me ? "bg-brand/6" : ""}`}>
        <span className="font-display text-base font-bold text-mute tabular-nums">{r.position}</span>
        <Avatar alias={r.player.alias} url={r.player.avatar_url} size={36} />
        <span className="min-w-0">
          <span className="flex items-center gap-1 font-semibold">
            <span className="truncate">{r.player.alias}</span>
            <PlanBadge badge={badges.get(r.player.id)} />
            {me && <span className="text-xs font-normal text-mute">(tú)</span>}
          </span>
          <span className="flex flex-wrap gap-x-2 text-xs text-mute">
            <span className="whitespace-nowrap">{r.matches} partidas · {rate}%</span>
            {r.titles > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Trophy aria-hidden className="size-3.5 text-gold" />
                {r.titles} {r.titles === 1 ? "título" : "títulos"}
              </span>
            )}
          </span>
        </span>
        <span className="flex flex-col items-end">
          <span className="font-display text-lg font-bold tabular-nums"><span className="sr-only">Elo </span>{r.elo}</span>
          <Delta value={r.lastDelta} />
        </span>
      </Link>
    </li>
  );
}

/** Tu puesto, pegado abajo mientras se recorre la lista. */
function MyRank({ row, alias, avatarUrl, missing, season }: {
  row?: RankingRow; alias: string; avatarUrl: string | null; missing: number; season: boolean;
}) {
  return (
    <div className="sticky z-10" style={{ bottom: `calc(${ABOVE_BOTTOM_NAV} + 0.5rem)` }}>
      <Link href="/perfil"
        className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-bg/95 px-4 py-2 shadow-[0_6px_20px_-8px_rgb(0_0_0/0.3)] backdrop-blur">
        <Avatar alias={alias} url={avatarUrl} size={32} />
        {row ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-mute">Tu puesto</span>
              <span className="block font-display text-lg leading-tight font-bold tabular-nums">{row.position}.º</span>
            </span>
            <span className="flex flex-col items-end">
              <span className="font-display text-lg font-bold tabular-nums"><span className="sr-only">Elo </span>{row.elo}</span>
              <Delta value={row.lastDelta} />
            </span>
          </>
        ) : (
          <span className="min-w-0 flex-1 text-sm">
            {season || missing === 0
              ? "Aún no tienes las partidas mínimas para entrar en este ranking."
              : `Te ${missing === 1 ? "falta 1 partida" : `faltan ${missing} partidas`} para entrar en el ranking.`}
          </span>
        )}
      </Link>
    </div>
  );
}
