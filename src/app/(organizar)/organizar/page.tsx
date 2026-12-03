import { AlertTriangle, ChevronRight, CircleArrowRight, ClipboardList, Clock, Plus } from "lucide-react";
import Link from "next/link";
import { Fab } from "@/components/Fab";
import { StatusPill } from "@/components/StatusPill";
import { AreaHeader, Empty, buttonClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { ACTIVE, loadManagedTournaments, loadOpenMatches, nextStep, statusLine, type ManagedTournament, type OpenMatch } from "@/lib/manage";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/types";

/**
 * Panel del organizador (RF-65): sus torneos por estado, con lo que pide acción arriba.
 * Un admin ve los de todos.
 */
export default async function OrganizarPage() {
  const { supabase, profile } = await getSessionProfile();
  const admin = isAdmin(profile);
  const [settings, tournaments] = await Promise.all([
    loadSettings(supabase),
    loadManagedTournaments(supabase, { userId: profile!.id, onlyMine: !admin }),
  ]);
  const active = tournaments.filter((t) => (ACTIVE as readonly string[]).includes(t.status));
  const done = tournaments.filter((t) => !(ACTIVE as readonly string[]).includes(t.status)).slice(0, 10);
  const open = await loadOpenMatches(supabase, admin ? undefined : active.map((t) => t.id));

  const limit = Date.now() - settings.confirm_timeout_minutes * 60_000;
  const disputes = open.filter((m) => m.status === "disputed");
  const overdue = open.filter((m) => m.status === "reported" && m.reported_at && new Date(m.reported_at).getTime() < limit);
  const steps = active.map((t) => ({ t, step: nextStep(t) })).filter((x) => x.step);
  const attention = disputes.length + overdue.length + steps.length;

  const playing = active.filter((t) => t.status === "swiss" || t.status === "top_cut");
  const preparing = active.filter((t) => !playing.includes(t));

  return (
    <>
      <AreaHeader title="Mis torneos">
        {admin ? "Como admin ves los torneos de todos los organizadores." : "Los torneos que organizas, como dueño o co-organizador."}
      </AreaHeader>

      {tournaments.length === 0 ? (
        <Empty icon={ClipboardList} title="Aún no organizas ningún torneo"
          action={<Link href="/organizar/nuevo" className={buttonClass()}><Plus aria-hidden className="size-4" /> Crear el primero</Link>}>
          Crea un torneo, publícalo para abrir las reservas y llévalo desde aquí ronda a ronda.
        </Empty>
      ) : (
        <div className="flex flex-col gap-8">
          <section aria-labelledby="sec-atencion" className="flex flex-col gap-3">
            <h2 id="sec-atencion" className="flex items-baseline gap-2 font-display text-xl font-bold">
              Necesita atención <span className="text-base font-normal text-mute tabular-nums">{attention}</span>
            </h2>
            {attention === 0 ? (
              <Empty>Todo en orden: no hay disputas, resultados atascados ni pasos pendientes.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {disputes.map((m) => <MatchItem key={m.id} m={m} tone="danger" label="En disputa: decide el resultado" />)}
                {overdue.map((m) => <MatchItem key={m.id} m={m} tone="gold" label={`Sin confirmar hace más de ${settings.confirm_timeout_minutes} min`} />)}
                {steps.map(({ t, step }) => (
                  <li key={t.id}>
                    <Link href={`/organizar/torneos/${t.id}`}
                      className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2 ${step!.urgent ? "border-danger/40 bg-danger/5" : "border-line bg-card hover:border-brand"}`}>
                      {step!.urgent
                        ? <AlertTriangle aria-hidden className="size-5 shrink-0 text-danger" />
                        : <CircleArrowRight aria-hidden className="size-5 shrink-0 text-brand" />}
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate font-semibold">{t.name}</span>
                        <span className="text-mute">{step!.text}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <TournamentList id="sec-juego" title="En juego" items={playing} showOwner={admin} empty="Ningún torneo en juego ahora mismo." />
          <TournamentList id="sec-prep" title="En preparación" items={preparing} showOwner={admin} empty="Nada en preparación. Crea un torneo nuevo." />
          {done.length > 0 && <TournamentList id="sec-hechos" title="Terminados" items={done} showOwner={admin} />}
        </div>
      )}

      <Fab href="/organizar/nuevo" label="Nuevo torneo" icon={Plus} />
    </>
  );
}

function TournamentList({ id, title, items, showOwner, empty }: {
  id: string; title: string; items: ManagedTournament[]; showOwner: boolean; empty?: string;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="flex items-baseline gap-2 font-display text-xl font-bold">
        {title} <span className="text-base font-normal text-mute tabular-nums">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        empty && <Empty>{empty}</Empty>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {items.map((t) => (
            <li key={t.id}>
              <Link href={`/organizar/torneos/${t.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-card">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{t.name}</span>
                    <StatusPill status={t.status} />
                  </span>
                  <span className="mt-0.5 block text-xs text-mute">
                    {statusLine(t, formatDateTime(t.registration_deadline))}
                    {showOwner && t.owner && ` · de ${t.owner.alias}`}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const TONE = {
  danger: { box: "border-danger/40 bg-danger/5", text: "text-danger" },
  gold: { box: "border-gold/40 bg-gold/10", text: "text-gold" },
};

function MatchItem({ m, tone, label }: { m: OpenMatch; tone: keyof typeof TONE; label: string }) {
  const Icon = tone === "danger" ? AlertTriangle : Clock;
  return (
    <li>
      <Link href={`/organizar/torneos/${m.tournament.id}?tab=rondas`} className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-2 ${TONE[tone].box}`}>
        <Icon aria-hidden className={`size-5 shrink-0 ${TONE[tone].text}`} />
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold">
            {m.p1.alias} {m.player1_games !== null ? `${m.player1_games}-${m.player2_games}` : "vs"} {m.p2?.alias}
          </span>
          <span className="block truncate text-mute">
            {m.tournament.name} · {m.round.phase === "top" ? "Top cut" : `Ronda ${m.round.number}`} · Mesa {m.table_number}
          </span>
          <span className={`block text-xs font-semibold ${TONE[tone].text}`}>{label}</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
      </Link>
    </li>
  );
}
