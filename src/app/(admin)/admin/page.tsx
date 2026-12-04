import { AlertTriangle, ChevronRight, Clock, DatabaseZap, Gauge, Smartphone, Swords } from "lucide-react";
import Link from "next/link";
import { AreaHeader, Empty } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS } from "@/lib/domain/format";
import { loadOpenMatches } from "@/lib/manage";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { STATUS_LABEL, type TournamentStatus } from "@/lib/types";

const DAY = 24 * 60 * 60_000;
/** La sincronización de cartas es diaria: con más de 2 días sin correr, algo falla. */
const SYNC_STALE_DAYS = 2;

/**
 * Inicio de administración (RF-72): cifras de la plataforma y avisos de cualquier
 * torneo, cada uno con su enlace.
 */
export default async function AdminInicioPage() {
  const { supabase } = await getSessionProfile();
  const now = Date.now();
  const weekAgo = new Date(now - 7 * DAY).toISOString();
  const monthAgo = new Date(now - 30 * DAY).toISOString();

  const [settings, users, newUsers, tournaments, played, open, sync, elo, duels] = await Promise.all([
    loadSettings(supabase),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
    supabase.from("tournaments").select("id, name, status, registrations(count)").eq("registrations.status", "confirmed"),
    supabase.from("matches").select("id", { count: "exact", head: true })
      .eq("status", "confirmed").not("player2_id", "is", null).gte("confirmed_at", monthAgo),
    loadOpenMatches(supabase),
    supabase.from("card_sync").select("synced_at").eq("id", 1).maybeSingle(),
    supabase.rpc("admin_elo_check"),
    // Duelos amistosos en disputa, o reportados con un solo móvil: los cierra un admin que no
    // juegue si el rival no los confirma (RF-82 y RF-112).
    supabase.from("matches")
      .select("id, challenge_id, status, single_device, player1_games, player2_games, p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias)")
      .not("challenge_id", "is", null)
      .or("status.eq.disputed,and(status.eq.reported,single_device.is.true)")
      .order("reported_at"),
  ]);
  if (duels.error) throw new Error(`No se pudieron cargar los duelos pendientes: ${duels.error.message}`);
  const duelItems = (duels.data ?? []) as unknown as {
    id: string; challenge_id: string; status: "reported" | "disputed"; single_device: boolean;
    player1_games: number; player2_games: number; p1: { alias: string }; p2: { alias: string };
  }[];
  const duelDisputes = duelItems.filter((m) => m.status === "disputed");
  const oneDevice = duelItems.filter((m) => m.status === "reported");

  const ts = (tournaments.data ?? []) as { id: string; name: string; status: TournamentStatus; registrations: { count: number }[] }[];
  const byStatus = new Map<TournamentStatus, number>();
  for (const t of ts) byStatus.set(t.status, (byStatus.get(t.status) ?? 0) + 1);

  const stuckLimit = now - settings.confirm_timeout_minutes * 60_000;
  const oldDisputes = open.filter((m) => m.status === "disputed" && m.reported_at && new Date(m.reported_at).getTime() < now - DAY);
  const disputes = open.filter((m) => m.status === "disputed" && !oldDisputes.includes(m));
  const stuck = open.filter((m) => m.status === "reported" && m.reported_at && new Date(m.reported_at).getTime() < stuckLimit);
  const fewPlayers = ts.filter((t) => t.status === "registration_closed" && (t.registrations[0]?.count ?? 0) < MIN_PLAYERS);
  const syncedAt = sync.data?.synced_at as string | undefined;
  const syncStale = !syncedAt || new Date(syncedAt).getTime() < now - SYNC_STALE_DAYS * DAY;
  const eloOff = (elo.data ?? []).length;

  type Alert = { key: string; href: string; tone: "danger" | "gold"; title: string; text: string; icon?: "duel" | "device" };
  const alerts: Alert[] = [
    ...oldDisputes.map((m) => ({
      key: m.id, href: `/organizar/torneos/${m.tournament.id}?tab=rondas`, tone: "danger" as const,
      title: `${m.p1.alias} vs ${m.p2?.alias ?? "—"}`, text: `${m.tournament.name}: disputa sin resolver (reportada hace más de 24 h)`,
    })),
    ...disputes.map((m) => ({
      key: m.id, href: `/organizar/torneos/${m.tournament.id}?tab=rondas`, tone: "gold" as const,
      title: `${m.p1.alias} vs ${m.p2?.alias ?? "—"}`, text: `${m.tournament.name}: en disputa`,
    })),
    ...duelDisputes.map((m) => ({
      key: m.id, href: `/admin/duelos/${m.challenge_id}`, tone: "danger" as const, icon: "duel" as const,
      title: `${m.p1.alias} ${m.player1_games}-${m.player2_games} ${m.p2.alias}`, text: "Duelo amistoso en disputa",
    })),
    ...oneDevice.map((m) => ({
      key: m.id, href: `/admin/duelos/${m.challenge_id}`, tone: "gold" as const, icon: "device" as const,
      title: `${m.p1.alias} ${m.player1_games}-${m.player2_games} ${m.p2.alias}`,
      text: "Duelo con un solo móvil: falta que lo confirme el rival o un admin",
    })),
    ...stuck.map((m) => ({
      key: m.id, href: `/organizar/torneos/${m.tournament.id}?tab=rondas`, tone: "gold" as const,
      title: `${m.p1.alias} ${m.player1_games}-${m.player2_games} ${m.p2?.alias ?? ""}`,
      text: `${m.tournament.name}: sin confirmar hace más de ${settings.confirm_timeout_minutes} min`,
    })),
    ...fewPlayers.map((t) => ({
      key: t.id, href: `/organizar/torneos/${t.id}`, tone: "danger" as const,
      title: t.name, text: `Inscripciones cerradas con ${t.registrations[0]?.count ?? 0} jugadores`,
    })),
    ...(syncStale ? [{
      key: "sync", href: "/admin/configuracion", tone: "danger" as const, title: "Catálogo de cartas",
      text: syncedAt ? `Sin sincronizar desde el ${formatDateTime(syncedAt)}: revisa la acción de GitHub` : "Aún no se ha sincronizado nunca",
    }] : []),
    ...(eloOff ? [{
      key: "elo", href: "/admin/elo", tone: "danger" as const, title: "Elo",
      text: `${eloOff} ${eloOff === 1 ? "perfil no cuadra" : "perfiles no cuadran"} con su historial`,
    }] : []),
  ];

  const stats: [string, number | string][] = [
    ["Usuarios activos", users.count ?? 0],
    ["Nuevos esta semana", newUsers.count ?? 0],
    ["Partidas en 30 días", played.count ?? 0],
    ["Torneos en juego", (byStatus.get("swiss") ?? 0) + (byStatus.get("top_cut") ?? 0)],
  ];
  const statusOrder: TournamentStatus[] = ["draft", "published", "registration_closed", "swiss", "top_cut", "finished", "cancelled"];

  return (
    <>
      <AreaHeader title="Administración">Lo que pasa en toda la plataforma y lo que necesita atención.</AreaHeader>

      <div className="flex flex-col gap-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 bg-card px-4 py-3">
              <dt className="text-xs font-semibold text-mute">{label}</dt>
              <dd className="font-display text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="sec-avisos" className="flex flex-col gap-3">
          <h2 id="sec-avisos" className="flex items-baseline gap-2 font-display text-xl font-bold">
            Avisos <span className="text-base font-normal text-mute tabular-nums">{alerts.length}</span>
          </h2>
          {alerts.length === 0 ? (
            <Empty>Todo en orden: sin disputas (de torneo ni de duelos), resultados atascados ni problemas con las cartas o el Elo.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {alerts.map((a) => {
                const Icon = a.icon === "duel" ? Swords : a.icon === "device" ? Smartphone : a.key === "sync" ? DatabaseZap : a.key === "elo" ? Gauge : a.tone === "danger" ? AlertTriangle : Clock;
                return (
                  <li key={a.key}>
                    <Link href={a.href} className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2 ${
                      a.tone === "danger" ? "border-danger/40 bg-danger/5" : "border-gold/40 bg-gold/10"}`}>
                      <Icon aria-hidden className={`size-5 shrink-0 ${a.tone === "danger" ? "text-danger" : "text-gold"}`} />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate font-semibold">{a.title}</span>
                        <span className="text-mute">{a.text}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="sec-estados" className="flex flex-col gap-3">
          <h2 id="sec-estados" className="font-display text-xl font-bold">Torneos por estado</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {statusOrder.map((st) => (
              <li key={st}>
                <Link href={`/admin/torneos?estado=${st}`} className="flex min-h-14 flex-col justify-center rounded-xl border border-line px-3 py-2 hover:border-brand">
                  <span className="font-display text-xl font-bold tabular-nums">{byStatus.get(st) ?? 0}</span>
                  <span className="text-xs text-mute">{STATUS_LABEL[st]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
