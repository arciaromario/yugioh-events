import { Plus, Trophy } from "lucide-react";
import Link from "next/link";
import { ActivityFeed } from "@/components/ActivityFeed";
import { Avatar } from "@/components/Avatar";
import { Fab } from "@/components/Fab";
import { StatusPill } from "@/components/StatusPill";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { Card, Empty, PageHeader } from "@/components/ui";
import { loadActivity } from "@/lib/social";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize, type Tournament } from "@/lib/types";
import { Organizo } from "./Organizo";

const TABS = {
  proximos: { label: "Próximos", statuses: ["draft", "published", "registration_closed"] },
  "en-curso": { label: "En curso", statuses: ["swiss", "top_cut"] },
  finalizados: { label: "Finalizados", statuses: ["finished", "cancelled"] },
} as const;
type Tab = keyof typeof TABS;

export default async function TorneosPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const { supabase, profile } = await getSessionProfile();
  // Los organizadores tienen además «Organizo», con los suyos, y crean torneos desde el FAB.
  const organizer = canOrganize(profile);
  const tabKeys: (Tab | "organizo")[] = [...(Object.keys(TABS) as Tab[]), ...(organizer ? ["organizo" as const] : [])];
  const labels: Record<string, string> = { ...Object.fromEntries(Object.entries(TABS).map(([k, v]) => [k, v.label])), organizo: "Organizo" };
  // Cierra las inscripciones vencidas al momento (pg_cron lo hace también cada 5 minutos).
  await supabase.rpc("close_expired_registrations");

  const nav = (active: string) => (
    <nav aria-label="Filtrar torneos" className={`mb-4 grid ${organizer ? "grid-cols-4" : "grid-cols-3"} rounded-lg bg-card p-1 text-sm font-semibold`}>
      {tabKeys.map((t) => (
        <Link key={t} href={`/torneos?tab=${t}`} aria-current={t === active ? "page" : undefined}
          className={`flex min-h-11 items-center justify-center rounded-md px-1 text-center ${t === active ? "bg-bg text-ink shadow-sm" : "text-mute"}`}>
          {labels[t]}
        </Link>
      ))}
    </nav>
  );
  const fab = organizer && <Fab href="/torneos/nuevo" label="Nuevo torneo" icon={Plus} />;

  if (organizer && raw === "organizo") {
    return (
      <>
        <PageHeader title="Torneos" />
        {nav("organizo")}
        <Organizo supabase={supabase} userId={profile!.id} />
        {fab}
      </>
    );
  }
  const tab: Tab = raw && raw in TABS ? (raw as Tab) : "proximos";

  // Actividad de los que sigo (RF-97), solo en la pestaña de inicio.
  const activityP = tab === "proximos" ? loadActivity(supabase, 10) : Promise.resolve([]);
  const { data } = await supabase
    .from("tournaments")
    .select("*, registrations(count)")
    .in("status", [...TABS[tab].statuses])
    .eq("registrations.status", "confirmed")
    .order("starts_at", { ascending: tab === "proximos" });
  const tournaments = (data ?? []) as (Tournament & { registrations: { count: number }[] })[];

  // Historial (RF-39): de los finalizados, participantes y posiciones del top.
  type Placed = { tournament_id: string; final_position: number | null; player: { alias: string; avatar_url: string | null } };
  const results = new Map<string, { players: number; podium: Placed[] }>();
  const finishedIds = tournaments.filter((t) => t.status === "finished").map((t) => t.id);
  if (finishedIds.length) {
    const { data: regs } = await supabase
      .from("registrations")
      .select("tournament_id, final_position, player:profiles(alias, avatar_url)")
      .in("tournament_id", finishedIds)
      .not("final_position", "is", null)
      .order("final_position");
    for (const r of (regs ?? []) as unknown as Placed[]) {
      const e = results.get(r.tournament_id) ?? { players: 0, podium: [] };
      e.players += 1;
      e.podium.push(r);
      results.set(r.tournament_id, e);
    }
  }

  const activity = await activityP;

  return (
    <>
      <PageHeader title="Torneos" />
      {nav(tab)}
      {tournaments.length === 0 ? (
        <Empty icon={Trophy} title="No hay torneos aquí">
          {tab === "proximos" ? "Cuando se publique uno lo verás aquí y podrás reservar tu puesto."
            : tab === "en-curso" ? "Ningún torneo se está jugando ahora mismo."
            : "Aún no ha terminado ningún torneo. Aquí quedarán los resultados y los campeones."}
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {tournaments.map((t) => t.status === "finished" ? (
            <li key={t.id}><FinishedCard t={t} result={results.get(t.id)} /></li>
          ) : (
            <li key={t.id}>
              <Link href={`/torneos/${t.id}`}>
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-lg font-bold leading-tight">{t.name}</h2>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-brand">
                      {t.registrations[0]?.count ?? 0}/{t.capacity}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-mute">
                    {formatDateTime(t.starts_at)}
                    {t.location ? ` · ${t.location}` : ""}
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">{t.game_format} · Bo{t.best_of} <StatusPill status={t.status} /></p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {activity.length > 0 && <ActivityFeed items={activity} />}
      {fab}
    </>
  );
}

type Result = { players: number; podium: { final_position: number | null; player: { alias: string; avatar_url: string | null } }[] };

/** Torneo finalizado en el historial: campeón, top y número de participantes (RF-39). */
function FinishedCard({ t, result }: { t: Tournament; result?: Result }) {
  const champion = result?.podium.find((r) => r.final_position === 1);
  const top = (result?.podium ?? []).filter((r) => (r.final_position ?? 99) <= Math.max(t.top_cut ?? 0, 1));
  return (
    <Link href={`/torneos/${t.id}`}>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-bold leading-tight">{t.name}</h2>
          <span className="shrink-0 text-sm text-mute">{formatDate(t.starts_at)}</span>
        </div>
        {champion && (
          <p className="mt-3 flex items-center gap-2">
            <Trophy aria-hidden className="size-5 shrink-0 text-gold" />
            <Avatar alias={champion.player.alias} url={champion.player.avatar_url} size={28} />
            <span className="min-w-0 truncate font-semibold"><span className="sr-only">Campeón: </span>{champion.player.alias}</span>
          </p>
        )}
        {top.length > 1 && (
          <p className="mt-2 text-sm text-mute">
            Top {top.length}: {top.map((r) => r.player.alias).join(", ")}
          </p>
        )}
        <p className="mt-1 text-sm text-mute">
          {result?.players ?? 0} {result?.players === 1 ? "jugador" : "jugadores"} · {t.game_format} · Bo{t.best_of}
        </p>
      </Card>
    </Link>
  );
}
