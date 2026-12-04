import { Ban, ExternalLink, History, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { AuditList } from "@/components/AuditList";
import { Avatar } from "@/components/Avatar";
import { FabAction } from "@/components/FabAction";
import { RoundMatches } from "@/components/RoundMatches";
import { StatusPill } from "@/components/StatusPill";
import { TabBar } from "@/components/TabBar";
import { TournamentForm } from "@/components/TournamentForm";
import { Empty, linkClass } from "@/components/ui";
import { loadAuditNames, type AuditEntry } from "@/lib/audit";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS, recommendFormat } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament, type Registration, type RegistrationStatus, type TournamentMatch, type TournamentRound } from "@/lib/tournament";
import { isAdmin } from "@/lib/types";
import {
  cancelTournament, closeRegistration, closeSwiss, dropPlayer, generateRound, publishTournament, removePlayer, reopenRegistration,
  repairRound, updateTournament,
} from "./actions";
import { AddPlayer } from "./AddPlayer";
import { AdminResult } from "./AdminResult";
import { CoOrganizers } from "./CoOrganizers";
import { StructureForm } from "./StructureForm";

const STAGE: Record<number, string> = { 1: "Final", 2: "Semifinales", 4: "Cuartos de final", 8: "Octavos de final" };
const roundName = (r: TournamentRound) => (r.phase === "top" ? STAGE[r.matches.length] ?? `Top, ronda ${r.number}` : `Ronda ${r.number}`);

type TabKey = "resumen" | "inscritos" | "rondas" | "ajustes" | "historial";

/**
 * Gestión de un torneo (RF-67): resumen y siguiente paso, inscritos, rondas y
 * resultados, ajustes (editar, estructura, co-organizadores, cancelar) e historial de
 * cambios (RF-69). Postgres comprueba en cada acción que quien la hace puede gestionarlo.
 */
export default async function GestionTorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; ronda?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam, ronda } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  await supabase.rpc("close_expired_registrations");
  const [view, { data: canManage }, { data: isOwner }, settings] = await Promise.all([
    loadTournament(supabase, id),
    supabase.rpc("can_manage_tournament", { p_tournament: id }),
    supabase.rpc("is_tournament_owner", { p_tournament: id }),
    loadSettings(supabase),
  ]);
  if (!view || !canManage) notFound();

  const { tournament: t, confirmed, waitlist, rounds, current, statusOf } = view;
  const me = user!.id;
  const admin = isAdmin(profile);
  const preStart = ["draft", "published", "registration_closed"].includes(t.status);
  const inProgress = t.status === "swiss" || t.status === "top_cut";
  const started = rounds.length > 0;
  const top = t.top_cut ?? 0;
  const proposal = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length, settings.format_table) : null;
  const pendingInRound = current ? current.matches.length - current.confirmed : 0;
  const champion = view.finalStandings.find((r) => r.finalPosition === 1);
  const players = started ? view.registrations.filter((r) => r.status !== "waitlist") : confirmed;

  const openMatches = current ? current.matches.filter((m) => m.status === "disputed" || m.status === "reported").length : 0;
  const tabs = [
    { key: "resumen", label: "Resumen", href: `/organizar/torneos/${id}` },
    { key: "inscritos", label: "Inscritos", href: `/organizar/torneos/${id}?tab=inscritos`, hint: started ? String(players.length) : `${confirmed.length}/${t.capacity}` },
    ...(started ? [{ key: "rondas", label: "Rondas", href: `/organizar/torneos/${id}?tab=rondas`, hint: openMatches ? String(openMatches) : undefined }] : []),
    { key: "ajustes", label: "Ajustes", href: `/organizar/torneos/${id}?tab=ajustes` },
    { key: "historial", label: "Historial", href: `/organizar/torneos/${id}?tab=historial` },
  ];
  const tab: TabKey = tabs.some((x) => x.key === tabParam) ? (tabParam as TabKey) : "resumen";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-logo text-3xl font-bold tracking-tight text-balance">{t.name}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusPill status={t.status} />
          {t.status === "swiss" && t.swiss_rounds && <span className="text-sm text-mute tabular-nums">Ronda {t.current_round} de {t.swiss_rounds}</span>}
          {t.status === "top_cut" && current && <span className="text-sm text-mute">{roundName(current)}</span>}
          {/* El admin no usa la app de jugadores (RF-114). */}
          {!admin && (
            <Link href={`/torneos/${id}`} className={linkClass}>
              Ver como jugador <ExternalLink aria-hidden className="size-4" />
            </Link>
          )}
        </div>
      </header>

      <TabBar label="Gestión del torneo" tabs={tabs} active={tab} />

      {tab === "resumen" && (
        <div className="flex flex-col gap-5">
          <NextStep
            status={t.status} players={confirmed.length} capacity={t.capacity} proposal={proposal}
            pendingInRound={pendingInRound} swissFinished={view.swissFinished} canAdvance={view.canAdvance} top={top} id={id}
          />
          {t.status === "cancelled" && (
            <p role="status" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm">
              <Ban aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
              Este torneo se canceló. Se avisó a todos los inscritos.
            </p>
          )}
          {champion && (
            <p className="flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
              <Trophy aria-hidden className="size-6 shrink-0 text-gold" />
              <span>Campeón: <b>{champion.player.alias}</b></span>
            </p>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card p-4 text-sm">
            <dt className="text-mute">Fecha</dt><dd>{formatDateTime(t.starts_at)}</dd>
            <dt className="text-mute">Lugar</dt><dd>{t.location ?? "Por definir"}</dd>
            <dt className="text-mute">Formato</dt><dd>{t.game_format} · Bo{t.best_of}</dd>
            {preStart && <><dt className="text-mute">Inscripción</dt><dd>Hasta el {formatDateTime(t.registration_deadline)}</dd></>}
            <dt className="text-mute">Inscritos</dt><dd className="tabular-nums">{confirmed.length} de {t.capacity}{waitlist.length ? ` · ${waitlist.length} en espera` : ""}</dd>
            <dt className="text-mute">Estructura</dt>
            <dd>
              {t.swiss_rounds
                ? `${t.swiss_rounds} rondas suizas${top ? ` + top ${top}` : ""}`
                : proposal ? `${proposal.swissRounds} rondas + top ${proposal.topCut} (propuesta)` : `Mínimo ${MIN_PLAYERS} jugadores`}
            </dd>
          </dl>
          {t.status === "registration_closed" && confirmed.length >= MIN_PLAYERS && (
            <section aria-labelledby="sec-estructura" className="flex flex-col gap-3 rounded-xl border border-line p-4">
              <h2 id="sec-estructura" className="font-display text-lg font-bold">Estructura</h2>
              <p className="text-sm text-mute">Ajusta las rondas y el top si quieres antes de iniciar.</p>
              <StructureForm id={id} players={confirmed.length} rounds={t.swiss_rounds ?? 3} top={top} table={settings.format_table} />
            </section>
          )}
          {t.status === "registration_closed" && (
            <div className="self-start">
              <ActionButton small icon="unlock" label="Reabrir inscripciones" action={reopenRegistration.bind(null, id)} />
            </div>
          )}
        </div>
      )}

      {tab === "inscritos" && (
        <Inscritos id={id} preStart={preStart} inProgress={inProgress} draft={t.status === "draft"}
          players={players} waitlist={waitlist.map((r) => r.player.alias)} started={started} supabase={supabase} />
      )}

      {tab === "rondas" && started && (
        <Rondas id={id} rounds={rounds} ronda={ronda} current={current} inProgress={inProgress} canRepair={view.canRepair}
          statusOf={statusOf} bestOf={t.best_of} me={me} currentRound={t.current_round} status={t.status} supabase={supabase} />
      )}

      {tab === "ajustes" && (
        <div className="flex flex-col gap-8">
          <section aria-labelledby="sec-editar" className="flex flex-col gap-3">
            <h2 id="sec-editar" className="font-display text-xl font-bold">Datos del torneo</h2>
            {preStart ? (
              <TournamentForm formats={settings.game_formats} tournament={t} action={updateTournament.bind(null, id)}
                submitLabel="Guardar cambios" maxCapacity={admin ? 64 : settings.organizer_max_capacity} />
            ) : (
              <p className="text-sm text-mute">El torneo ya empezó: sus datos no se pueden editar.</p>
            )}
          </section>
          <section aria-labelledby="sec-staff" className="flex flex-col gap-3 border-t border-line pt-6">
            <div>
              <h2 id="sec-staff" className="font-display text-xl font-bold">Organizadores</h2>
              <p className="text-sm text-mute">Los co-organizadores gestionan el torneo igual que el dueño, salvo cancelarlo o cambiar a los co-organizadores.</p>
            </div>
            <Staff id={id} canEdit={Boolean(isOwner)} supabase={supabase} />
          </section>
          {preStart && (
            <section aria-labelledby="sec-cancelar" className="flex flex-col gap-3 border-t border-line pt-6">
              <h2 id="sec-cancelar" className="font-display text-xl font-bold">Cancelar el torneo</h2>
              <p className="text-sm text-mute">Se avisa a todos los inscritos y a la lista de espera. No se puede deshacer.</p>
              {isOwner ? (
                <div className="self-start">
                  <ActionButton small icon="cancel" variant="danger-outline" label="Cancelar torneo"
                    action={cancelTournament.bind(null, id)}
                    confirm={{ text: `¿Cancelar «${t.name}»? Pasará a Finalizados como cancelado y no se podrá jugar.`, cta: "Sí, cancelar" }} />
                </div>
              ) : (
                <p className="text-sm">Solo el dueño del torneo o un admin puede cancelarlo.</p>
              )}
            </section>
          )}
        </div>
      )}

      {tab === "historial" && <Historial id={id} supabase={supabase} />}

      {/* Acción principal de cada estado */}
      {t.status === "draft" && <FabAction icon="play" label="Publicar" action={publishTournament.bind(null, id)} />}
      {t.status === "published" && (
        <FabAction icon="lock" label="Cerrar inscripciones" action={closeRegistration.bind(null, id)}
          confirm={{
            title: "¿Cerrar las inscripciones?",
            text: proposal
              ? `Nadie más podrá reservar. Con ${confirmed.length} jugadores se proponen ${proposal.swissRounds} rondas y top ${proposal.topCut}; podrás ajustarlo y reabrir si hace falta.`
              : `Hacen falta al menos ${MIN_PLAYERS} inscritos (hay ${confirmed.length}).`,
            cta: "Cerrar inscripciones",
          }} />
      )}
      {t.status === "registration_closed" && confirmed.length >= MIN_PLAYERS && (
        <FabAction icon="play" label="Iniciar torneo" action={generateRound.bind(null, id)}
          confirm={{
            title: "¿Iniciar el torneo?",
            text: `Se empareja la ronda 1 al azar entre los ${confirmed.length} jugadores${confirmed.length % 2 ? " (uno tendrá bye)" : ""}. Después ya no se podrá editar, cancelar ni cambiar inscritos.`,
            cta: "Iniciar",
          }} />
      )}
      {view.canAdvance && current && (
        <FabAction icon="next" label={`Generar ronda ${current.number + 1}`} action={generateRound.bind(null, id)}
          confirm={{
            title: `¿Generar la ronda ${current.number + 1}?`,
            text: "Se empareja por puntos, sin repetir rivales; si hay número impar, el bye va al peor clasificado que aún no lo haya tenido. No hay empates: cada partida tiene un ganador.",
            cta: "Generar ronda",
          }} />
      )}
      {view.swissFinished && (
        <FabAction icon={top ? "next" : "check"} label={top ? `Pasar al top ${top}` : "Finalizar torneo"} action={closeSwiss.bind(null, id)}
          confirm={top ? {
            title: `¿Pasar al top ${top}?`,
            text: `La clasificación del suizo queda fija y se emparejan los ${top} primeros por posición (1.º contra ${top}.º…). Después el top avanza solo y la final cierra el torneo.`,
            cta: `Pasar al top ${top}`,
          } : {
            title: "¿Finalizar el torneo?",
            text: "Las posiciones finales serán las de la clasificación del suizo y el torneo pasará a Finalizados.",
            cta: "Finalizar",
          }} />
      )}
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof getSessionProfile>>["supabase"];

/** Qué toca hacer ahora, en una frase (RF-67, Resumen). */
function NextStep({ status, players, capacity, proposal, pendingInRound, swissFinished, canAdvance, top, id }: {
  status: string; players: number; capacity: number; proposal: { swissRounds: number; topCut: number } | null;
  pendingInRound: number; swissFinished: boolean; canAdvance: boolean; top: number; id: string;
}) {
  let text: React.ReactNode = null;
  let urgent = false;
  if (status === "draft") text = "Es un borrador: solo lo veis los organizadores. Publícalo para abrir las reservas.";
  else if (status === "published") text = `Inscripciones abiertas: ${players} de ${capacity} puestos. Al cerrarlas se propone la estructura${proposal ? ` (${proposal.swissRounds} rondas y top ${proposal.topCut})` : ""}.`;
  else if (status === "registration_closed" && players < MIN_PLAYERS) {
    urgent = true;
    text = `Las inscripciones se cerraron con ${players} ${players === 1 ? "jugador" : "jugadores"} y hacen falta al menos ${MIN_PLAYERS}. Reabre las inscripciones, inscribe a alguien a mano o cancela el torneo.`;
  } else if (status === "registration_closed") text = `Inscripciones cerradas con ${players} jugadores. Ajusta la estructura si quieres y pulsa «Iniciar torneo».`;
  else if (swissFinished) text = top ? `Fase suiza terminada: pulsa «Pasar al top ${top}».` : "Fase suiza terminada: pulsa «Finalizar torneo».";
  else if (pendingInRound > 0) text = <>Faltan <b>{pendingInRound}</b> {pendingInRound === 1 ? "partida" : "partidas"} por confirmar. <Link href={`/organizar/torneos/${id}?tab=rondas`} className="font-semibold text-brand underline">Ver la ronda</Link></>;
  else if (canAdvance) text = "Ronda completa: ya puedes generar la siguiente. Si hay un error, corrígelo antes en Rondas.";
  else if (status === "top_cut") text = "El top avanza solo al confirmarse cada ronda; la final cierra el torneo.";
  else if (status === "finished") text = "Torneo finalizado.";
  if (!text) return null;
  return (
    <p role={urgent ? "alert" : undefined} className={`rounded-xl border p-4 text-sm ${urgent ? "border-danger/40 bg-danger/5 text-danger" : "border-brand/30 bg-brand-solid/5"}`}>
      <span className="mb-1 block text-xs font-semibold text-mute">Siguiente paso</span>
      {text}
    </p>
  );
}

async function Inscritos({ id, preStart, inProgress, draft, players, waitlist, started, supabase }: {
  id: string; preStart: boolean; inProgress: boolean; draft: boolean; started: boolean;
  players: Registration[];
  waitlist: string[]; supabase: Supabase;
}) {
  let candidates: { id: string; alias: string }[] = [];
  if (preStart && !draft) {
    const { data: regs } = await supabase.from("registrations").select("player_id").eq("tournament_id", id);
    const taken = new Set((regs ?? []).map((r) => r.player_id));
    const { data } = await supabase.from("profiles").select("id, alias").eq("is_active", true).neq("role", "admin").order("alias");
    candidates = (data ?? []).filter((p) => !taken.has(p.id));
  }
  return (
    <section aria-label="Inscritos" className="flex flex-col gap-4">
      {preStart && !draft && <AddPlayer id={id} candidates={candidates} />}
      {draft && <p className="text-sm text-mute">Publica el torneo para poder inscribir jugadores.</p>}
      {inProgress && (
        <p className="text-sm text-mute">
          Retirar o descalificar a un jugador lo saca de los emparejamientos; si tiene una partida abierta, la gana su rival por abandono (sin Elo).
        </p>
      )}
      {players.length === 0 ? (
        <Empty>Aún no hay inscritos.</Empty>
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {players.map((r, i) => (
            <li key={r.player.id} className="flex flex-col gap-2 py-2">
              <div className="flex min-h-11 items-center gap-3">
                <span className="w-5 text-right text-sm text-mute tabular-nums">{i + 1}</span>
                <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${r.status === "confirmed" ? "" : "text-mute line-through decoration-1"}`}>{r.player.alias}</span>
                  {r.status === "dropped" && <span className="block text-xs text-mute">Retirado</span>}
                  {r.status === "disqualified" && <span className="block text-xs text-danger">Descalificado</span>}
                  {r.status === "confirmed" && r.deck && <span className="block truncate text-xs text-mute">{r.deck}</span>}
                </span>
                <span className="text-sm text-mute tabular-nums">{r.player.elo}</span>
                {preStart && (
                  <ActionButton small icon="trash" variant="danger-outline" label="Quitar"
                    action={removePlayer.bind(null, id, r.player.id)}
                    confirm={{ text: `¿Quitar a ${r.player.alias} del torneo? Si hay lista de espera, entra el primero.`, cta: "Quitar" }} />
                )}
              </div>
              {inProgress && r.status === "confirmed" && (
                <div className="flex flex-wrap justify-end gap-2">
                  <ActionButton small icon="cancel" variant="secondary" label="Retirar"
                    action={dropPlayer.bind(null, id, r.player.id, false)}
                    confirm={{ text: `¿Retirar a ${r.player.alias}? Deja de emparejarse y, si tiene una partida abierta, la gana su rival.`, cta: "Retirar" }} />
                  <ActionButton small icon="cancel" variant="danger-outline" label="Descalificar"
                    action={dropPlayer.bind(null, id, r.player.id, true)}
                    confirm={{ text: `¿Descalificar a ${r.player.alias}? Igual que retirarlo, pero queda marcado como descalificado.`, cta: "Descalificar" }} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {waitlist.length > 0 && !started && <p className="text-sm text-mute">Lista de espera, por orden: {waitlist.join(", ")}</p>}
    </section>
  );
}

async function Rondas({ id, rounds, ronda, current, inProgress, canRepair, statusOf, bestOf, me, currentRound, status, supabase }: {
  id: string; rounds: TournamentRound[]; ronda?: string; current: TournamentRound | null; inProgress: boolean; canRepair: boolean;
  statusOf: Record<string, RegistrationStatus>; bestOf: 1 | 3; me: string;
  currentRound: number; status: string; supabase: Supabase;
}) {
  const ordered = [...rounds].sort((a, b) => a.number - b.number);
  const shown = ordered.find((r) => String(r.number) === ronda) ?? current ?? ordered.at(-1)!;
  const tabs = ordered.map((r) => ({
    key: String(r.number),
    label: roundName(r),
    href: `/organizar/torneos/${id}?tab=rondas&ronda=${r.number}`,
    hint: r.confirmed < r.matches.length ? `${r.confirmed}/${r.matches.length}` : undefined,
  }));

  // Partidas que juega quien gestiona: Postgres decide si puede decidirlas (RF-61).
  const mine = shown.matches.filter((m) => m.p1.id === me || m.p2?.id === me);
  const decidable = new Map<string, boolean>();
  await Promise.all(mine.map(async (m) => {
    const { data } = await supabase.rpc("can_decide_match", { p_match: m.id });
    decidable.set(m.id, Boolean(data));
  }));

  // Corregir: en el suizo, cualquier ronda con el torneo en curso; en el top, solo la fase en curso.
  const correctable = inProgress && (shown.phase === "swiss" || shown.number === currentRound);
  const control = (m: TournamentMatch) => {
    if (!inProgress || !m.p2 || m.walkover || (m.status === "confirmed" && !correctable)) return null;
    if (decidable.get(m.id) === false) {
      return <p className="text-right text-xs text-mute">Juegas esta partida: la confirma tu rival, otro organizador o un admin.</p>;
    }
    return (
      <AdminResult tournamentId={id} matchId={m.id} p1={m.p1.alias} p2={m.p2.alias} status={m.status}
        reported={m.p1Games !== null && m.p2Games !== null ? [m.p1Games, m.p2Games] : null} bestOf={bestOf} />
    );
  };

  return (
    <section aria-label="Rondas y resultados" className="flex flex-col gap-4">
      {tabs.length > 1 && <TabBar label="Rondas" tabs={tabs} active={String(shown.number)} />}
      {inProgress && shown === current && (
        <p className="text-sm text-mute">
          Valida lo reportado con un toque, pon el marcador de una partida pendiente o decide una disputa. Al confirmar se aplica el Elo.
          {status === "swiss" && " Los resultados del suizo se pueden corregir mientras el torneo siga en curso."}
        </p>
      )}
      {canRepair && shown === current && (
        <div className="self-start">
          <ActionButton small icon="shuffle" label="Volver a emparejar" action={repairRound.bind(null, id)}
            confirm={{
              text: shown.number === 1
                ? "Se sortea de nuevo la ronda 1 con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado."
                : `Se empareja de nuevo la ronda ${shown.number} por puntos con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado.`,
              cta: "Volver a emparejar",
            }} />
        </div>
      )}
      <RoundMatches round={shown} me={me} statusOf={statusOf} control={control} />
    </section>
  );
}

async function Staff({ id, canEdit, supabase }: { id: string; canEdit: boolean; supabase: Supabase }) {
  const { data } = await supabase.from("tournament_staff")
    .select("kind, user:profiles!tournament_staff_user_id_fkey(id, alias, avatar_url)").eq("tournament_id", id);
  const staff = (data ?? []) as unknown as { kind: "owner" | "co"; user: { id: string; alias: string; avatar_url: string | null } }[];
  const owner = staff.find((s) => s.kind === "owner")?.user ?? null;
  const cos = staff.filter((s) => s.kind === "co").map((s) => s.user).sort((a, b) => a.alias.localeCompare(b.alias));
  let candidates: { id: string; alias: string; avatar_url: string | null }[] = [];
  if (canEdit) {
    const taken = new Set(staff.map((s) => s.user.id));
    const { data: orgs } = await supabase.from("profiles").select("id, alias, avatar_url")
      .eq("role", "organizer").eq("is_active", true).order("alias");
    candidates = (orgs ?? []).filter((p) => !taken.has(p.id));
  }
  return <CoOrganizers id={id} owner={owner} cos={cos} candidates={candidates} canEdit={canEdit} />;
}

async function Historial({ id, supabase }: { id: string; supabase: Supabase }) {
  const { data } = await supabase.from("audit_log").select("*").eq("tournament_id", id)
    .order("created_at", { ascending: false }).limit(200);
  const entries = (data ?? []) as AuditEntry[];
  const names = await loadAuditNames(supabase, entries);
  return (
    <section aria-label="Historial de cambios" className="flex flex-col gap-3">
      <p className="text-sm text-mute">Quién hizo cada cambio en el torneo y cuándo. No se puede editar ni borrar.</p>
      {entries.length === 0
        ? <Empty icon={History} title="Sin cambios registrados">Aquí aparecerán la publicación, el cierre de inscripciones, cada ronda y las correcciones.</Empty>
        : <AuditList entries={entries} names={names} />}
    </section>
  );
}
