import { Ban, CloudOff, History, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setRegistrationDeck } from "@/app/actions";
import { ActionButton } from "@/components/ActionButton";
import { AuditList } from "@/components/AuditList";
import { Avatar } from "@/components/Avatar";
import { DeckPicker } from "@/components/DeckPicker";
import { FabAction } from "@/components/FabAction";
import { RoundMatches } from "@/components/RoundMatches";
import { StatusPill } from "@/components/StatusPill";
import { TabBar } from "@/components/TabBar";
import { TournamentForm } from "@/components/TournamentForm";
import { Empty, buttonClass } from "@/components/ui";
import { loadAuditNames, type AuditEntry } from "@/lib/audit";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS, recommendFormat } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament, type TournamentMatch, type TournamentRound } from "@/lib/tournament";
import { isAdmin } from "@/lib/types";
import {
  cancelTournament, closeRegistration, closeSwiss, dropPlayer, forceEndOffline, generateRound, publishTournament, removePlayer,
  reopenRegistration, repairRound, updateTournament,
} from "./actions";
import { AddPlayer } from "./AddPlayer";
import { AdminResult } from "./AdminResult";
import { OfflineStart } from "./OfflineStart";
import { CoOrganizers } from "./CoOrganizers";
import { ReserveButton } from "./ReserveButton";
import { Standings } from "./Standings";
import { StructureForm } from "./StructureForm";

/** Nombre de cada fase del top según cuántas partidas tiene. */
const STAGE: Record<number, string> = { 1: "Final", 2: "Semifinales", 4: "Cuartos de final", 8: "Octavos de final" };
const stageName = (r: TournamentRound) => STAGE[r.matches.length] ?? `Ronda ${r.number}`;

type Supabase = Awaited<ReturnType<typeof getSessionProfile>>["supabase"];

/**
 * Página de un torneo. La ven igual jugadores y organizadores; a quien puede gestionarlo
 * (dueño, co-organizador o admin, RF-60) le añade la gestión en el mismo sitio: siguiente
 * paso, inscribir y quitar jugadores, estructura, resultados de cada ronda, ajustes,
 * historial (RF-69) y la acción principal de cada estado en el FAB. Postgres comprueba
 * el permiso en cada acción.
 *
 * La usan /torneos/[id] (app de jugadores) y /admin/torneos/[id] (el admin no juega y
 * la ve dentro de su panel, RF-114): `base` es la ruta de cada una.
 */
export async function TournamentScreen({ id, tabParam, base }: {
  id: string; tabParam?: string; base: "/torneos" | "/admin/torneos";
}) {
  const { supabase, user, profile } = await getSessionProfile();
  // Cierra las inscripciones vencidas al momento (pg_cron lo hace también cada 5 minutos).
  await supabase.rpc("close_expired_registrations");
  const [view, { data: canManageData }, { data: isOwner }, settings] = await Promise.all([
    loadTournament(supabase, id),
    supabase.rpc("can_manage_tournament", { p_tournament: id }),
    supabase.rpc("is_tournament_owner", { p_tournament: id }),
    loadSettings(supabase),
  ]);
  if (!view) notFound();

  const canManage = Boolean(canManageData);
  const admin = isAdmin(profile);
  const { tournament: t, confirmed, waitlist, rounds, standings, current, topRounds, finalStandings, statusOf } = view;
  // Sin conexión (RF-166): mientras alguien lo gestiona desde su teléfono, aquí no se gestiona.
  const offlineBy = t.offline_by ?? null;
  const manage = canManage && !offlineBy;
  const offlineAlias = offlineBy
    ? offlineBy === user?.id ? "Tú" : ((await supabase.from("profiles").select("alias").eq("id", offlineBy).maybeSingle()).data?.alias ?? "Otro organizador")
    : null;
  const preStart = ["draft", "published", "registration_closed"].includes(t.status);
  const inProgress = t.status === "swiss" || t.status === "top_cut";
  const finished = t.status === "finished";
  const started = rounds.length > 0;
  const mine = view.registrations.find((r) => r.player.id === user?.id);
  const open = t.status === "published" && new Date(t.registration_deadline) > new Date();
  const proposal = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length, settings.format_table) : null;
  const pendingInRound = current ? current.matches.length - current.confirmed : 0;
  const champion = finalStandings.find((r) => r.finalPosition === 1);
  const top = t.top_cut ?? 0;
  const href = (tab: string) => `${base}/${id}?tab=${tab}`;
  // Deck con el que juego (RF-95): se elige mientras el torneo no ha empezado.
  const pickDeck = Boolean(user && mine?.status === "confirmed" && ["published", "registration_closed"].includes(t.status));
  const [myDecks, myDeck] = pickDeck ? await Promise.all([
    supabase.from("decks").select("id, name").eq("owner_id", user!.id).order("updated_at", { ascending: false }).then(({ data }) => data ?? []),
    supabase.from("registrations").select("deck_id").eq("tournament_id", t.id).eq("player_id", user!.id).maybeSingle()
      .then(({ data }) => (data?.deck_id as string | null) ?? null),
  ]) : [[], null];

  // Pestañas: Ronda 1…N del suizo, Top cut (todas sus fases), Clasificación e Info; quien
  // gestiona tiene además Ajustes e Historial, también antes de empezar.
  const swissRounds = rounds.filter((r) => r.phase === "swiss").sort((a, b) => a.number - b.number);
  const currentTop = topRounds.at(-1);
  const tabs = [
    ...swissRounds.map((r) => ({
      key: `r${r.number}`,
      label: `Ronda ${r.number}`,
      href: href(`r${r.number}`),
      hint: r.confirmed < r.matches.length ? `${r.confirmed}/${r.matches.length}` : undefined,
    })),
    ...(topRounds.length ? [{
      key: "top",
      label: "Top cut",
      href: href("top"),
      hint: currentTop && currentTop.confirmed < currentTop.matches.length ? `${currentTop.confirmed}/${currentTop.matches.length}` : undefined,
    }] : []),
    ...(started ? [{ key: "clasificacion", label: "Clasificación", href: href("clasificacion") }] : []),
    { key: "info", label: started ? "Info" : "Torneo", href: href("info") },
    ...(canManage ? [
      { key: "ajustes", label: "Ajustes", href: href("ajustes") },
      { key: "historial", label: "Historial", href: href("historial") },
    ] : []),
  ];
  const defaultTab = !started ? "info"
    : finished ? "clasificacion" : t.status === "top_cut" ? "top" : `r${current?.number ?? swissRounds.at(-1)?.number ?? 1}`;
  const tab = tabs.some((x) => x.key === tabParam) ? tabParam! : defaultTab;
  const shownRound = /^r\d+$/.test(tab) ? swissRounds.find((r) => `r${r.number}` === tab) : undefined;
  const showInfo = tab === "info";
  const players = started ? view.registrations.filter((r) => r.status !== "waitlist") : confirmed;
  const roundTab = current ? (current.phase === "top" ? "top" : `r${current.number}`) : "info";

  // Resultados que puede poner quien gestiona. Sus propias partidas solo si Postgres le
  // deja decidirlas (nadie decide la suya mientras haya otro organizador, RF-61).
  const decidable = new Map<string, boolean>();
  if (manage && inProgress && user) {
    const shown = shownRound ? [shownRound] : tab === "top" ? topRounds : [];
    const own = shown.flatMap((r) => r.matches).filter((m) => m.p1.id === user.id || m.p2?.id === user.id);
    await Promise.all(own.map(async (m) => {
      const { data } = await supabase.rpc("can_decide_match", { p_match: m.id });
      decidable.set(m.id, Boolean(data));
    }));
  }
  const control = (r: TournamentRound) => {
    if (!manage || !inProgress) return undefined;
    // Corregir: en el suizo, cualquier ronda con el torneo en curso; en el top, solo la fase en curso.
    const correctable = r.phase === "swiss" || r.number === t.current_round;
    return function MatchControl(m: TournamentMatch) {
      if (!m.p2 || m.walkover || (m.status === "confirmed" && !correctable)) return null;
      if (r.phase === "top" && r.number !== t.current_round) return null;
      if (decidable.get(m.id) === false) {
        return <p className="text-right text-xs text-mute">Juegas esta partida: la confirma tu rival, otro organizador o un admin.</p>;
      }
      return (
        <AdminResult tournamentId={id} matchId={m.id} p1={m.p1.alias} p2={m.p2.alias} status={m.status}
          reported={m.p1Games !== null && m.p2Games !== null ? [m.p1Games, m.p2Games] : null} bestOf={t.best_of} phase={r.phase} />
      );
    };
  };

  // Jugadores que quien gestiona puede inscribir a mano (el admin no juega).
  let candidates: { id: string; alias: string }[] = [];
  if (canManage && showInfo && preStart && t.status !== "draft") {
    const taken = new Set(view.registrations.map((r) => r.player.id));
    const { data } = await supabase.from("profiles").select("id, alias").eq("is_active", true).neq("role", "admin").order("alias");
    candidates = (data ?? []).filter((p) => !taken.has(p.id));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-logo text-3xl font-bold tracking-tight text-balance">{t.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusPill status={t.status} />
          {t.status === "swiss" && t.swiss_rounds && (
            <span className="text-sm text-mute tabular-nums">Ronda {t.current_round} de {t.swiss_rounds}</span>
          )}
          {t.status === "top_cut" && currentTop && <span className="text-sm text-mute">{stageName(currentTop)}</span>}
          {canManage && !admin && <span className="text-sm text-mute">· Lo organizas</span>}
        </div>
        {t.status === "cancelled" && (
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm">
            <Ban aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            Este torneo se canceló. Se avisó a todos los inscritos y no se jugará.
          </p>
        )}
        {champion && (
          <ChampionCard alias={champion.player.alias} avatarUrl={champion.player.avatar_url} link={!admin} />
        )}
        {manage && (
          <NextStep
            status={t.status} players={confirmed.length} capacity={t.capacity} proposal={proposal}
            pendingInRound={pendingInRound} swissFinished={view.swissFinished} canAdvance={view.canAdvance} top={top}
            roundHref={tab === roundTab ? undefined : href(roundTab)}
          />
        )}
        {offlineBy && (
          <OfflineBanner id={id} mine={offlineBy === user?.id} alias={offlineAlias!} since={t.offline_since ?? null} admin={admin} />
        )}
        {manage && ["registration_closed", "swiss", "top_cut"].includes(t.status) && (
          <div className="mt-3 flex flex-col"><OfflineStart id={id} /></div>
        )}
      </div>

      {/* Pestañas: todo el contenido del torneo va debajo */}
      {(started || canManage) && <TabBar label="Secciones del torneo" tabs={tabs} active={tab} />}

      {/* Detalles */}
      {showInfo && <>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card p-4 text-sm">
        <dt className="text-mute">Fecha</dt><dd>{formatDateTime(t.starts_at)}</dd>
        <dt className="text-mute">Lugar</dt><dd>{t.location ?? "Por definir"}</dd>
        <dt className="text-mute">Formato</dt><dd>{t.game_format} · Bo{t.best_of}</dd>
        {preStart && <><dt className="text-mute">Inscripción</dt><dd>Hasta el {formatDateTime(t.registration_deadline)}</dd></>}
        <dt className="text-mute">Estructura</dt>
        <dd>
          {t.swiss_rounds
            ? `${t.swiss_rounds} rondas suizas${top ? ` + top ${top}` : ""}`
            : proposal ? `${proposal.swissRounds} rondas + top ${proposal.topCut} (propuesta)` : `Mínimo ${MIN_PLAYERS} jugadores`}
        </dd>
      </dl>
      {t.description && <p className="-mt-2 whitespace-pre-line">{t.description}</p>}
      </>}

      {/* Estructura antes de iniciar (quien gestiona) */}
      {showInfo && manage && t.status === "registration_closed" && (
        <section aria-labelledby="sec-estructura" className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <h2 id="sec-estructura" className="font-display text-lg font-bold">Estructura</h2>
          {confirmed.length >= MIN_PLAYERS ? <>
            <p className="text-sm text-mute">Ajusta las rondas y el top si quieres antes de iniciar.</p>
            <StructureForm id={id} players={confirmed.length} rounds={t.swiss_rounds ?? 3} top={top} table={settings.format_table} />
          </> : (
            <p className="text-sm text-mute">Hacen falta al menos {MIN_PLAYERS} jugadores para empezar.</p>
          )}
          <div className="self-start">
            <ActionButton small icon="unlock" label="Reabrir inscripciones" action={reopenRegistration.bind(null, id)} />
          </div>
        </section>
      )}

      {/* Reserva de puesto (el admin no juega) */}
      {showInfo && preStart && !admin && (
        <ReserveButton
          tournamentId={t.id} open={open}
          mine={mine?.status === "confirmed" || mine?.status === "waitlist" ? mine.status : undefined}
          spotsLeft={Math.max(0, t.capacity - confirmed.length)}
        />
      )}
      {showInfo && pickDeck && (
        <DeckPicker
          label="Tu deck en este torneo"
          hint="Los demás lo verán en la lista de inscritos y contará en el récord del deck."
          decks={myDecks} current={myDeck}
          save={setRegistrationDeck.bind(null, t.id)}
        />
      )}

      {/* Ronda del suizo */}
      {shownRound && (
        <section aria-label={`Ronda ${shownRound.number}`} className="flex flex-col gap-3">
          {manage && inProgress && shownRound === current && (
            <p className="text-sm text-mute">
              Valida lo reportado con un toque, pon el marcador de una partida pendiente o decide una disputa. Al confirmar se aplica el Elo.
              {t.status === "swiss" && " Los resultados del suizo se pueden corregir mientras el torneo siga en curso."}
            </p>
          )}
          {manage && view.canRepair && shownRound === current && <RepairButton id={id} round={shownRound.number} />}
          <RoundMatches round={shownRound} me={user?.id} statusOf={statusOf} control={control(shownRound)} />
        </section>
      )}

      {/* Top cut: todas sus fases, de la primera a la final */}
      {started && tab === "top" && (
        <section aria-label="Top cut" className="flex flex-col gap-5">
          {t.status === "top_cut" && (
            <p className="text-sm text-mute">Eliminación directa a Bo{t.best_of}, sin empates. Al confirmarse cada fase se empareja la siguiente; la final cierra el torneo.</p>
          )}
          {manage && view.canRepair && current?.phase === "top" && <RepairButton id={id} round={current.number} />}
          {topRounds.map((r) => (
            <div key={r.number} className="flex flex-col gap-2">
              <h2 className="flex items-baseline justify-between font-display text-lg font-bold">
                {stageName(r)}
                <span className="text-sm font-normal text-mute tabular-nums">{r.confirmed}/{r.matches.length}</span>
              </h2>
              <RoundMatches round={r} me={user?.id} statusOf={statusOf} control={control(r)} />
            </div>
          ))}
        </section>
      )}

      {/* Clasificación: posiciones finales (si terminó) y la del suizo */}
      {started && tab === "clasificacion" && (
        <div className="flex flex-col gap-6">
          {finished && finalStandings.length > 0 && (
            <section aria-labelledby="sec-final" className="flex flex-col gap-2">
              <h2 id="sec-final" className="font-display text-lg font-bold">Posiciones finales</h2>
              <ol className="divide-y divide-line rounded-xl border border-line">
                {finalStandings.map((r) => {
                  const row = <>
                    <span className={`w-8 font-display text-lg font-bold tabular-nums ${r.finalPosition === 1 ? "text-gold" : "text-mute"}`}>
                      {r.finalPosition}.º
                    </span>
                    <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{r.player.alias}</span>
                    {r.finalPosition === 1 && <Trophy aria-label="Campeón" className="size-5 text-gold" />}
                    {r.status === "dropped" && <span className="text-xs text-mute">Retirado</span>}
                    {r.status === "disqualified" && <span className="text-xs text-danger">Descalificado</span>}
                  </>;
                  return (
                    <li key={r.player.id}>
                      {admin
                        ? <div className="flex min-h-12 items-center gap-3 px-4 py-2">{row}</div>
                        : <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`} className="flex min-h-12 items-center gap-3 px-4 py-2">{row}</Link>}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          <section aria-labelledby="sec-suizo" className="flex flex-col gap-2">
            {(finished || topRounds.length > 0) && <h2 id="sec-suizo" className="font-display text-lg font-bold">Fase suiza</h2>}
            {standings.length > 0
              ? <Standings rows={standings} topCut={top} me={user?.id} statusOf={statusOf} />
              : <p className="text-sm text-mute">La clasificación aparece con el primer resultado confirmado.</p>}
          </section>
        </div>
      )}

      {/* Inscritos, con los controles de quien gestiona */}
      {showInfo && (
        <section aria-labelledby="sec-inscritos" className="flex flex-col gap-3">
          <h2 id="sec-inscritos" className="font-display text-xl font-bold tracking-tight">
            Inscritos <span className="text-mute tabular-nums">{started ? players.length : `${confirmed.length}/${t.capacity}`}</span>
          </h2>
          {manage && preStart && (t.status === "draft"
            ? <p className="-mt-1 text-sm text-mute">Publica el torneo para poder inscribir jugadores.</p>
            : <AddPlayer id={id} candidates={candidates} />)}
          {manage && inProgress && (
            <p className="-mt-1 text-sm text-mute">
              Retirar o descalificar a un jugador lo saca de los emparejamientos; si tiene una partida abierta, la gana su rival por abandono (sin Elo).
            </p>
          )}
          {players.length === 0 ? (
            <p className="text-sm text-mute">Aún no hay inscritos.</p>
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
                    {manage && preStart && (
                      <ActionButton small icon="trash" variant="danger-outline" label="Quitar"
                        action={removePlayer.bind(null, id, r.player.id)}
                        confirm={{ text: `¿Quitar a ${r.player.alias} del torneo? Si hay lista de espera, entra el primero.`, cta: "Quitar" }} />
                    )}
                  </div>
                  {manage && inProgress && r.status === "confirmed" && (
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
          {waitlist.length > 0 && !started && (
            <p className="text-sm text-mute">Lista de espera, por orden: {waitlist.map((r) => r.player.alias).join(", ")}</p>
          )}
        </section>
      )}

      {/* Ajustes (quien gestiona): datos, organizadores y cancelar */}
      {canManage && tab === "ajustes" && (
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

      {canManage && tab === "historial" && <Historial id={id} supabase={supabase} />}

      {/* Acción principal de cada estado, en el FAB (quien gestiona) */}
      {manage && t.status === "draft" && <FabAction icon="play" label="Publicar" action={publishTournament.bind(null, id)} />}
      {manage && t.status === "published" && (
        <FabAction icon="lock" label="Cerrar inscripciones" action={closeRegistration.bind(null, id)}
          confirm={{
            title: "¿Cerrar las inscripciones?",
            text: proposal
              ? `Nadie más podrá reservar. Con ${confirmed.length} jugadores se proponen ${proposal.swissRounds} rondas y top ${proposal.topCut}; podrás ajustarlo y reabrir si hace falta.`
              : `Hacen falta al menos ${MIN_PLAYERS} inscritos (hay ${confirmed.length}).`,
            cta: "Cerrar inscripciones",
          }} />
      )}
      {manage && t.status === "registration_closed" && confirmed.length >= MIN_PLAYERS && (
        <FabAction icon="play" label="Iniciar torneo" action={generateRound.bind(null, id)}
          confirm={{
            title: "¿Iniciar el torneo?",
            text: `Se empareja la ronda 1 al azar entre los ${confirmed.length} jugadores${confirmed.length % 2 ? " (uno tendrá bye)" : ""}. Después ya no se podrá editar, cancelar ni cambiar inscritos.`,
            cta: "Iniciar",
          }} />
      )}
      {manage && view.canAdvance && current && (
        <FabAction icon="next" label={`Generar ronda ${current.number + 1}`} action={generateRound.bind(null, id)}
          confirm={{
            title: `¿Generar la ronda ${current.number + 1}?`,
            text: "Se empareja por puntos, sin repetir rivales; si hay número impar, el bye va al peor clasificado que aún no lo haya tenido. Victoria 3 puntos; empate y derrota, 0.",
            cta: "Generar ronda",
          }} />
      )}
      {manage && view.swissFinished && (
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

function ChampionCard({ alias, avatarUrl, link }: { alias: string; avatarUrl: string | null; link: boolean }) {
  const body = <>
    <Trophy aria-hidden className="size-7 shrink-0 text-gold" />
    <Avatar alias={alias} url={avatarUrl} size={40} />
    <span className="min-w-0">
      <span className="block text-xs font-semibold text-gold">Campeón</span>
      <span className="block truncate font-display text-xl font-bold">{alias}</span>
    </span>
  </>;
  const cls = "mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3";
  return link
    ? <Link href={`/jugadores/${encodeURIComponent(alias)}`} className={cls}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

/** Aviso de que el torneo se gestiona sin conexión (RF-166, RF-169). */
function OfflineBanner({ id, mine, alias, since, admin }: { id: string; mine: boolean; alias: string; since: string | null; admin: boolean }) {
  return (
    <div role="status" className="mt-4 flex flex-col gap-3 rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm">
      <p className="flex items-start gap-2">
        <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0 text-gold" />
        <span>
          {mine
            ? <>Gestionas este torneo <b>sin conexión</b>{since ? ` desde el ${formatDateTime(since)}` : ""}. Sigue en la pantalla sin conexión; al acabar, pulsa «Terminar sin conexión».</>
            : <><b>{alias}</b> gestiona este torneo sin conexión{since ? ` desde el ${formatDateTime(since)}` : ""}. Los resultados se verán cuando sincronice; mientras tanto no se pueden reportar.</>}
        </span>
      </p>
      {mine && (
        // Enlace normal: la pantalla sin conexión no forma parte de la navegación de la app.
        <a href={`/sin-conexion?t=${id}`} className={`${buttonClass()} min-h-11 self-start px-3 text-sm`}>
          <CloudOff aria-hidden className="size-4" /> Abrir gestión sin conexión
        </a>
      )}
      {!mine && admin && (
        <div className="self-start">
          <ActionButton small icon="unlock" variant="danger-outline" label="Terminar su modo sin conexión"
            action={forceEndOffline.bind(null, id)}
            confirm={{ text: `Úsalo solo si ${alias} perdió el teléfono o no puede sincronizar: lo que no haya sincronizado se perderá.`, cta: "Terminar" }} />
        </div>
      )}
    </div>
  );
}

function RepairButton({ id, round }: { id: string; round: number }) {
  return (
    <div className="self-start">
      <ActionButton small icon="shuffle" label="Volver a emparejar" action={repairRound.bind(null, id)}
        confirm={{
          text: round === 1
            ? "Se sortea de nuevo la ronda 1 con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado."
            : `Se empareja de nuevo la ronda ${round} con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado.`,
          cta: "Volver a emparejar",
        }} />
    </div>
  );
}

/** Qué toca hacer ahora, en una frase (solo para quien gestiona). */
function NextStep({ status, players, capacity, proposal, pendingInRound, swissFinished, canAdvance, top, roundHref }: {
  status: string; players: number; capacity: number; proposal: { swissRounds: number; topCut: number } | null;
  pendingInRound: number; swissFinished: boolean; canAdvance: boolean; top: number; roundHref?: string;
}) {
  let text: React.ReactNode = null;
  let urgent = false;
  if (status === "draft") text = "Es un borrador: solo lo veis los organizadores. Publícalo para abrir las reservas.";
  else if (status === "published") text = `Inscripciones abiertas: ${players} de ${capacity} puestos. Al cerrarlas se propone la estructura${proposal ? ` (${proposal.swissRounds} rondas y top ${proposal.topCut})` : ""}.`;
  else if (status === "registration_closed" && players < MIN_PLAYERS) {
    urgent = true;
    text = `Las inscripciones se cerraron con ${players} ${players === 1 ? "jugador" : "jugadores"} y hacen falta al menos ${MIN_PLAYERS}. Reabre las inscripciones, inscribe a alguien a mano o cancela el torneo en Ajustes.`;
  } else if (status === "registration_closed") text = `Inscripciones cerradas con ${players} jugadores. Ajusta la estructura si quieres y pulsa «Iniciar torneo».`;
  else if (swissFinished) text = top ? `Fase suiza terminada: pulsa «Pasar al top ${top}».` : "Fase suiza terminada: pulsa «Finalizar torneo».";
  else if (pendingInRound > 0) {
    text = <>
      {pendingInRound === 1 ? "Falta" : "Faltan"} <b>{pendingInRound}</b> {pendingInRound === 1 ? "partida" : "partidas"} por confirmar.
      {roundHref && <> <Link href={roundHref} className="font-semibold text-brand underline">Ver la ronda</Link></>}
    </>;
  } else if (canAdvance) text = "Ronda completa: ya puedes generar la siguiente. Si hay un error, corrígelo antes.";
  else if (status === "top_cut") text = "El top avanza solo al confirmarse cada ronda; la final cierra el torneo.";
  if (!text) return null;
  return (
    <p role={urgent ? "alert" : undefined} className={`mt-4 rounded-xl border p-4 text-sm ${urgent ? "border-danger/40 bg-danger/5 text-danger" : "border-brand/30 bg-brand-solid/5"}`}>
      <span className="mb-1 block text-xs font-semibold text-mute">Siguiente paso</span>
      {text}
    </p>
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
