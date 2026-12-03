import { AlertTriangle, CalendarRange, ChevronRight, Clock, Plus, Settings, Smartphone, Swords, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusPill } from "@/components/StatusPill";
import { Empty, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Tournament } from "@/lib/types";

type OpenMatch = {
  id: string; status: "reported" | "disputed"; reported_at: string | null; table_number: number;
  player1_games: number | null; player2_games: number | null;
  tournament: { id: string; name: string; status: string };
  round: { number: number; phase: "swiss" | "top" };
  p1: { alias: string }; p2: { alias: string } | null;
};

const SHORTCUTS: { href: string; label: string; hint: string; icon: LucideIcon }[] = [
  { href: "/admin/nuevo", label: "Nuevo torneo", hint: "Crear y publicar", icon: Plus },
  { href: "/admin/usuarios", label: "Usuarios", hint: "Cuentas y roles", icon: UsersRound },
  { href: "/admin/temporadas", label: "Temporadas", hint: "Por periodo", icon: CalendarRange },
  { href: "/admin/configuracion", label: "Configuración", hint: "Formatos y Elo", icon: Settings },
];

/** Panel del admin (RF-42): lo que necesita atención, los torneos activos y los accesos. */
export default async function PanelPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");

  const [settings, { data: openData }, { data: tData }, { data: duelData, error: duelError }] = await Promise.all([
    loadSettings(supabase),
    supabase.from("matches")
      .select(`id, status, reported_at, table_number, player1_games, player2_games,
        tournament:tournaments!inner(id, name, status), round:rounds(number, phase),
        p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias)`)
      .in("status", ["reported", "disputed"])
      .in("tournament.status", ["swiss", "top_cut"])
      .order("reported_at"),
    supabase.from("tournaments").select("*, registrations(count)")
      .in("status", ["draft", "published", "registration_closed", "swiss", "top_cut"])
      .eq("registrations.status", "confirmed")
      .order("starts_at"),
    // Duelos amistosos en disputa, o reportados con un solo móvil: los cierra un admin que no
    // juegue si el rival no los confirma (RF-82 y RF-112).
    supabase.from("matches")
      .select("id, challenge_id, status, single_device, player1_games, player2_games, p1:profiles!matches_player1_id_fkey(alias), p2:profiles!matches_player2_id_fkey(alias)")
      .not("challenge_id", "is", null)
      .or("status.eq.disputed,and(status.eq.reported,single_device.is.true)")
      .order("reported_at"),
  ]);
  if (duelError) throw new Error(`No se pudieron cargar los duelos pendientes: ${duelError.message}`);
  const duelItems = (duelData ?? []) as unknown as {
    id: string; challenge_id: string; status: "reported" | "disputed"; single_device: boolean;
    player1_games: number; player2_games: number; p1: { alias: string }; p2: { alias: string };
  }[];
  const duelDisputes = duelItems.filter((m) => m.status === "disputed");
  const oneDevice = duelItems.filter((m) => m.status === "reported");
  const open = (openData ?? []) as unknown as OpenMatch[];
  const tournaments = (tData ?? []) as (Tournament & { registrations: { count: number }[] })[];
  const disputes = open.filter((m) => m.status === "disputed");
  const limit = Date.now() - settings.confirm_timeout_minutes * 60_000;
  const reported = open.filter((m) => m.status === "reported");
  const overdue = reported.filter((m) => m.reported_at && new Date(m.reported_at).getTime() < limit);
  const fewPlayers = tournaments.filter((t) => t.status === "registration_closed" && (t.registrations[0]?.count ?? 0) < MIN_PLAYERS);

  // Progreso de la ronda en curso de los torneos en juego.
  const playing = tournaments.filter((t) => t.status === "swiss" || t.status === "top_cut");
  const progress = new Map<string, { done: number; total: number }>();
  if (playing.length) {
    const { data } = await supabase.from("matches").select("status, tournament_id, round:rounds!inner(number)")
      .in("tournament_id", playing.map((t) => t.id));
    for (const m of (data ?? []) as unknown as { status: string; tournament_id: string; round: { number: number } }[]) {
      const t = playing.find((x) => x.id === m.tournament_id);
      if (!t || m.round.number !== t.current_round) continue;
      const p = progress.get(t.id) ?? { done: 0, total: 0 };
      p.total += 1;
      if (m.status === "confirmed") p.done += 1;
      progress.set(t.id, p);
    }
  }
  const attention = disputes.length + overdue.length + fewPlayers.length + duelDisputes.length + oneDevice.length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Panel de administración" />

      <nav aria-label="Accesos de administración" className="grid grid-cols-2 gap-2">
        {SHORTCUTS.map(({ href, label, hint, icon: Icon }) => (
          <Link key={href} href={href} className="flex min-h-16 items-center gap-3 rounded-xl border border-line bg-card px-3 py-2 hover:border-brand">
            <Icon aria-hidden className="size-5 shrink-0 text-brand" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{label}</span>
              <span className="block truncate text-xs text-mute">{hint}</span>
            </span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="sec-atencion" className="flex flex-col gap-3">
        <h2 id="sec-atencion" className="flex items-baseline gap-2 font-display text-xl font-bold">
          Necesita atención <span className="text-base font-normal text-mute tabular-nums">{attention}</span>
        </h2>
        {attention === 0 && reported.length === 0 ? (
          <Empty>Todo en orden: no hay disputas ni resultados esperando.</Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {disputes.map((m) => <MatchItem key={m.id} m={m} tone="danger" label="En disputa" />)}
            {duelDisputes.map((m) => (
              <li key={m.id}>
                <Link href={`/duelos/${m.challenge_id}`} className="flex min-h-14 items-center gap-3 rounded-xl border border-danger/40 bg-danger/5 px-4 py-2">
                  <Swords aria-hidden className="size-5 shrink-0 text-danger" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold">{m.p1.alias} {m.player1_games}-{m.player2_games} {m.p2.alias}</span>
                    <span className="block truncate text-mute">Duelo amistoso</span>
                    <span className="block text-xs font-semibold text-danger">En disputa</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                </Link>
              </li>
            ))}
            {oneDevice.map((m) => (
              <li key={m.id}>
                <Link href={`/duelos/${m.challenge_id}`} className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 py-2">
                  <Smartphone aria-hidden className="size-5 shrink-0 text-gold" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold">{m.p1.alias} {m.player1_games}-{m.player2_games} {m.p2.alias}</span>
                    <span className="block truncate text-mute">Duelo amistoso · gestor con un solo móvil</span>
                    <span className="block text-xs font-semibold text-gold">Falta que lo confirme el rival o un admin</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                </Link>
              </li>
            ))}
            {overdue.map((m) => <MatchItem key={m.id} m={m} tone="gold" label={`Sin confirmar hace más de ${settings.confirm_timeout_minutes} min`} />)}
            {reported.filter((m) => !overdue.includes(m)).map((m) => <MatchItem key={m.id} m={m} tone="mute" label="Esperando al rival" />)}
            {fewPlayers.map((t) => (
              <li key={t.id}>
                <Link href={`/torneos/${t.id}?tab=info`} className="flex min-h-14 items-center gap-3 rounded-xl border border-danger/40 bg-danger/5 px-4 py-2">
                  <AlertTriangle aria-hidden className="size-5 shrink-0 text-danger" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold">{t.name}</span>
                    Inscripciones cerradas con {t.registrations[0]?.count ?? 0} jugadores: reabre, inscribe a alguien o cancela.
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sec-activos" className="flex flex-col gap-3">
        <h2 id="sec-activos" className="flex items-baseline gap-2 font-display text-xl font-bold">
          Torneos activos <span className="text-base font-normal text-mute tabular-nums">{tournaments.length}</span>
        </h2>
        {tournaments.length === 0 ? (
          <Empty>No hay torneos activos. Crea uno desde «Nuevo torneo».</Empty>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {tournaments.map((t) => {
              const p = progress.get(t.id);
              const players = t.registrations[0]?.count ?? 0;
              return (
                <li key={t.id}>
                  <Link href={`/torneos/${t.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-card">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold">{t.name}</span>
                        <StatusPill status={t.status} />
                      </span>
                      <span className="mt-0.5 block text-xs text-mute">
                        {t.status === "published" && `${players}/${t.capacity} inscritos · cierra el ${formatDateTime(t.registration_deadline)}`}
                        {t.status === "draft" && "Borrador: aún no se ve"}
                        {t.status === "registration_closed" && `${players} inscritos · listo para iniciar`}
                        {(t.status === "swiss" || t.status === "top_cut") && p && `Ronda ${t.current_round}: ${p.done}/${p.total} confirmadas`}
                      </span>
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

const TONE = { danger: "border-danger/40 bg-danger/5 text-danger", gold: "border-gold/40 bg-gold/10 text-gold", mute: "border-line bg-card text-mute" };

function MatchItem({ m, tone, label }: { m: OpenMatch; tone: keyof typeof TONE; label: string }) {
  const tab = m.round.phase === "top" ? "top" : `r${m.round.number}`;
  return (
    <li>
      <Link href={`/torneos/${m.tournament.id}?tab=${tab}`} className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2 ${TONE[tone].split(" ").slice(0, 2).join(" ")}`}>
        {tone === "danger" ? <AlertTriangle aria-hidden className={`size-5 shrink-0 ${TONE[tone].split(" ")[2]}`} /> : <Clock aria-hidden className={`size-5 shrink-0 ${TONE[tone].split(" ")[2]}`} />}
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold text-ink">
            {m.p1.alias} {m.player1_games !== null ? `${m.player1_games}-${m.player2_games}` : "vs"} {m.p2?.alias}
          </span>
          <span className="block truncate text-mute">
            {m.tournament.name} · {m.round.phase === "top" ? "Top cut" : `Ronda ${m.round.number}`} · Mesa {m.table_number}
          </span>
          <span className={`block text-xs font-semibold ${TONE[tone].split(" ")[2]}`}>{label}</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
      </Link>
    </li>
  );
}
