import { Ban, Pencil, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { FabAction } from "@/components/FabAction";
import { StatusPill } from "@/components/StatusPill";
import { TabBar } from "@/components/TabBar";
import { buttonClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS, recommendFormat } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament, type TournamentRound } from "@/lib/tournament";
import {
  cancelTournament, closeRegistration, closeSwiss, dropPlayer, generateRound, publishTournament, removePlayer, reopenRegistration, repairRound,
} from "./actions";
import { AddPlayer } from "./AddPlayer";
import { ReserveButton } from "./ReserveButton";
import { RoundMatches } from "./Rounds";
import { Standings } from "./Standings";
import { StructureForm } from "./StructureForm";

/** Nombre de cada fase del top según cuántas partidas tiene. */
const STAGE: Record<number, string> = { 1: "Final", 2: "Semifinales", 4: "Cuartos de final", 8: "Octavos de final" };
const stageName = (r: TournamentRound) => STAGE[r.matches.length] ?? `Ronda ${r.number}`;

export default async function TorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  // Cierra las inscripciones vencidas al momento (pg_cron lo hace también cada 5 minutos).
  await supabase.rpc("close_expired_registrations");
  const view = await loadTournament(supabase, id);
  if (!view) notFound();

  const { tournament: t, confirmed, waitlist, rounds, standings, current, topRounds, finalStandings, statusOf } = view;
  const isAdmin = profile?.role === "admin";
  const preStart = ["draft", "published", "registration_closed"].includes(t.status);
  const inProgress = t.status === "swiss" || t.status === "top_cut";
  const finished = t.status === "finished";
  const started = rounds.length > 0;
  const mine = view.registrations.find((r) => r.player.id === user?.id);
  const open = t.status === "published" && new Date(t.registration_deadline) > new Date();
  const { format_table: formatTable } = await loadSettings(supabase);
  const proposal = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length, formatTable) : null;
  const pendingInRound = current ? current.matches.length - current.confirmed : 0;
  const champion = finalStandings.find((r) => r.finalPosition === 1);
  const top = t.top_cut ?? 0;

  // Pestañas: Ronda 1…N del suizo, Top cut (todas sus fases), Clasificación e Info.
  const swissRounds = rounds.filter((r) => r.phase === "swiss").sort((a, b) => a.number - b.number);
  const currentTop = topRounds.at(-1);
  const tabs = [
    ...swissRounds.map((r) => ({
      key: `r${r.number}`,
      label: `Ronda ${r.number}`,
      href: `/torneos/${id}?tab=r${r.number}`,
      hint: r.confirmed < r.matches.length ? `${r.confirmed}/${r.matches.length}` : undefined,
    })),
    ...(topRounds.length ? [{
      key: "top",
      label: "Top cut",
      href: `/torneos/${id}?tab=top`,
      hint: currentTop && currentTop.confirmed < currentTop.matches.length ? `${currentTop.confirmed}/${currentTop.matches.length}` : undefined,
    }] : []),
    { key: "clasificacion", label: "Clasificación", href: `/torneos/${id}?tab=clasificacion` },
    { key: "info", label: "Info", href: `/torneos/${id}?tab=info` },
  ];
  const defaultTab = finished ? "clasificacion" : t.status === "top_cut" ? "top" : `r${current?.number ?? swissRounds.at(-1)?.number ?? 1}`;
  const tab = tabs.some((x) => x.key === tabParam) ? tabParam! : defaultTab;
  const shownRound = tab.startsWith("r") ? swissRounds.find((r) => `r${r.number}` === tab) : undefined;
  const showInfo = !started || tab === "info";
  const players = started ? view.registrations.filter((r) => r.status !== "waitlist") : confirmed;

  // Jugadores que el admin puede inscribir a mano.
  let candidates: { id: string; alias: string }[] = [];
  if (isAdmin && preStart && t.status !== "draft") {
    const taken = new Set(view.registrations.map((r) => r.player.id));
    const { data } = await supabase.from("profiles").select("id, alias").eq("is_active", true).order("alias");
    candidates = (data ?? []).filter((p) => !taken.has(p.id));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-logo text-3xl font-bold tracking-tight">{t.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusPill status={t.status} />
          {t.status === "swiss" && t.swiss_rounds && (
            <span className="text-sm text-mute tabular-nums">Ronda {t.current_round} de {t.swiss_rounds}</span>
          )}
          {t.status === "top_cut" && currentTop && <span className="text-sm text-mute">{stageName(currentTop)}</span>}
        </div>
        {t.status === "cancelled" && (
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm">
            <Ban aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            Este torneo se canceló. Se avisó a todos los inscritos y no se jugará.
          </p>
        )}
        {champion && (
          <Link href={`/jugadores/${encodeURIComponent(champion.player.alias)}`}
            className="mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
            <Trophy aria-hidden className="size-7 shrink-0 text-gold" />
            <Avatar alias={champion.player.alias} url={champion.player.avatar_url} size={40} />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-gold">Campeón</span>
              <span className="block truncate font-display text-xl font-bold">{champion.player.alias}</span>
            </span>
          </Link>
        )}
      </div>

      {/* Pestañas del torneo empezado: todo su contenido va debajo */}
      {started && <TabBar label="Secciones del torneo" tabs={tabs} active={tab} />}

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

      {/* Gestión del admin antes de empezar */}
      {isAdmin && preStart && (
        <section aria-labelledby="sec-gestion" className="flex flex-col gap-4 rounded-xl border border-line p-4">
          <h2 id="sec-gestion" className="font-display text-lg font-bold">Gestión</h2>
          {t.status === "draft" && <p className="text-sm text-mute">Borrador: solo lo ven los admins. Publícalo para abrir las reservas.</p>}
          {t.status === "published" && (
            <p className="text-sm text-mute">
              Inscripciones abiertas: {confirmed.length} de {t.capacity} puestos. Al cerrarlas, el sistema propone las rondas y el top; podrás ajustarlos antes de empezar.
            </p>
          )}
          {t.status === "registration_closed" && (
            <>
              {confirmed.length < MIN_PLAYERS ? (
                <p role="alert" className="text-sm text-danger">
                  Las inscripciones se cerraron con {confirmed.length} {confirmed.length === 1 ? "jugador" : "jugadores"} y hacen falta al menos {MIN_PLAYERS} para empezar. Reabre las inscripciones, inscribe a alguien a mano o cancela el torneo.
                </p>
              ) : (
                <>
                  <p className="text-sm text-mute">Inscripciones cerradas con {confirmed.length} jugadores. Ajusta la estructura si quieres y pulsa Iniciar torneo.</p>
                  <StructureForm id={id} players={confirmed.length} rounds={t.swiss_rounds ?? 3} top={top} table={formatTable} />
                </>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Link href={`/torneos/${id}/editar`} className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`}>
              <Pencil aria-hidden className="size-4" /> Editar
            </Link>
            {t.status === "registration_closed" && (
              <ActionButton small icon="unlock" label="Reabrir inscripciones" action={reopenRegistration.bind(null, id)} />
            )}
            <ActionButton
              small icon="cancel" variant="danger-outline" label="Cancelar torneo"
              action={cancelTournament.bind(null, id)}
              confirm={{ text: `¿Cancelar «${t.name}»? Pasará a Finalizados como cancelado y no se podrá jugar.`, cta: "Sí, cancelar" }}
            />
          </div>
          {t.status !== "draft" && <AddPlayer id={id} candidates={candidates} />}
        </section>
      )}

      {/* Reserva de puesto */}
      {preStart && (
        <ReserveButton
          tournamentId={t.id} open={open}
          mine={mine?.status === "confirmed" || mine?.status === "waitlist" ? mine.status : undefined}
          spotsLeft={Math.max(0, t.capacity - confirmed.length)}
        />
      )}

      {/* Ronda del suizo */}
      {shownRound && (
        <section aria-label={`Ronda ${shownRound.number}`} className="flex flex-col gap-3">
          {isAdmin && t.status === "swiss" && current?.number === shownRound.number && (
            <p className="text-sm">
              {view.swissFinished
                ? top
                  ? <>Fase suiza terminada. <span className="text-mute">Pulsa «Pasar al top {top}» para emparejar el top por posición.</span></>
                  : <>Fase suiza terminada. <span className="text-mute">Pulsa «Finalizar torneo» para fijar las posiciones.</span></>
                : pendingInRound > 0
                  ? <>Faltan <b>{pendingInRound}</b> {pendingInRound === 1 ? "partida" : "partidas"} por confirmar. <span className="text-mute">Puedes confirmar tú cualquier resultado.</span></>
                  : <>Ronda completa. Ya puedes generar la siguiente; si hay un error, corrígelo antes.</>}
            </p>
          )}
          {isAdmin && view.canRepair && current?.number === shownRound.number && (
            <div className="self-start">
              <ActionButton
                small icon="shuffle" label="Volver a emparejar"
                action={repairRound.bind(null, id)}
                confirm={{
                  text: shownRound.number === 1
                    ? "Se sortea de nuevo la ronda 1 con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado."
                    : `Se empareja de nuevo la ronda ${shownRound.number} por puntos con los jugadores activos. Solo se puede mientras nadie haya reportado un resultado.`,
                  cta: "Volver a emparejar",
                }}
              />
            </div>
          )}
          <RoundMatches
            tournamentId={id} round={shownRound} me={user?.id} statusOf={statusOf} bestOf={t.best_of}
            isAdmin={isAdmin && inProgress}
            correctable={isAdmin && inProgress}
          />
        </section>
      )}

      {/* Top cut: todas sus fases, de la primera a la final */}
      {started && tab === "top" && (
        <section aria-label="Top cut" className="flex flex-col gap-5">
          {t.status === "top_cut" && (
            <p className="text-sm text-mute">Eliminación directa a Bo{t.best_of}, sin empates. Al confirmarse cada fase se empareja la siguiente; la final cierra el torneo.</p>
          )}
          {topRounds.map((r) => (
            <div key={r.number} className="flex flex-col gap-2">
              <h2 className="flex items-baseline justify-between font-display text-lg font-bold">
                {stageName(r)}
                <span className="text-sm font-normal text-mute tabular-nums">{r.confirmed}/{r.matches.length}</span>
              </h2>
              <RoundMatches
                tournamentId={id} round={r} me={user?.id} statusOf={statusOf} bestOf={t.best_of}
                isAdmin={isAdmin && t.status === "top_cut" && r.number === t.current_round}
                correctable={isAdmin && t.status === "top_cut" && r.number === t.current_round}
              />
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
                {finalStandings.map((r) => (
                  <li key={r.player.id}>
                    <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`} className="flex min-h-12 items-center gap-3 px-4 py-2">
                      <span className={`w-8 font-display text-lg font-bold tabular-nums ${r.finalPosition === 1 ? "text-gold" : "text-mute"}`}>
                        {r.finalPosition}.º
                      </span>
                      <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{r.player.alias}</span>
                      {r.finalPosition === 1 && <Trophy aria-label="Campeón" className="size-5 text-gold" />}
                      {r.status === "dropped" && <span className="text-xs text-mute">Retirado</span>}
                      {r.status === "disqualified" && <span className="text-xs text-danger">Descalificado</span>}
                    </Link>
                  </li>
                ))}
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

      {/* Inscritos (antes de empezar, o en Info) */}
      {showInfo && (
        <section aria-labelledby="sec-inscritos" className="flex flex-col gap-3">
          <h2 id="sec-inscritos" className="font-display text-xl font-bold tracking-tight">
            Inscritos <span className="text-mute tabular-nums">{started ? players.length : `${confirmed.length}/${t.capacity}`}</span>
          </h2>
          {isAdmin && inProgress && (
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
                  <div className="flex min-h-10 items-center gap-3">
                    <span className="w-5 text-right text-sm text-mute tabular-nums">{i + 1}</span>
                    <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-semibold ${r.status === "confirmed" ? "" : "text-mute line-through decoration-1"}`}>{r.player.alias}</span>
                      {r.status === "dropped" && <span className="block text-xs text-mute">Retirado</span>}
                      {r.status === "disqualified" && <span className="block text-xs text-danger">Descalificado</span>}
                      {r.status === "confirmed" && r.deck && <span className="block truncate text-xs text-mute">{r.deck}</span>}
                    </span>
                    <span className="text-sm text-mute tabular-nums">{r.player.elo}</span>
                    {isAdmin && preStart && (
                      <ActionButton
                        small icon="trash" variant="danger-outline" label="Quitar"
                        action={removePlayer.bind(null, id, r.player.id)}
                        confirm={{ text: `¿Quitar a ${r.player.alias} del torneo?`, cta: "Quitar" }}
                      />
                    )}
                  </div>
                  {isAdmin && inProgress && r.status === "confirmed" && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <ActionButton
                        small icon="cancel" variant="secondary" label="Retirar"
                        action={dropPlayer.bind(null, id, r.player.id, false)}
                        confirm={{ text: `¿Retirar a ${r.player.alias}? Deja de emparejarse y, si tiene una partida abierta, la gana su rival.`, cta: "Retirar" }}
                      />
                      <ActionButton
                        small icon="cancel" variant="danger-outline" label="Descalificar"
                        action={dropPlayer.bind(null, id, r.player.id, true)}
                        confirm={{ text: `¿Descalificar a ${r.player.alias}? Igual que retirarlo, pero queda marcado como descalificado.`, cta: "Descalificar" }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {waitlist.length > 0 && !started && (
            <p className="text-sm text-mute">Lista de espera: {waitlist.map((r) => r.player.alias).join(", ")}</p>
          )}
        </section>
      )}

      {/* Acción principal de cada estado, en el FAB (admin) */}
      {isAdmin && t.status === "draft" && <FabAction icon="play" label="Publicar" action={publishTournament.bind(null, id)} />}
      {isAdmin && t.status === "published" && (
        <FabAction
          icon="lock" label="Cerrar inscripciones" action={closeRegistration.bind(null, id)}
          confirm={{
            title: "¿Cerrar las inscripciones?",
            text: proposal
              ? `Nadie más podrá reservar. Con ${confirmed.length} jugadores se proponen ${proposal.swissRounds} rondas y top ${proposal.topCut}; podrás ajustarlo y reabrir si hace falta.`
              : `Hacen falta al menos ${MIN_PLAYERS} inscritos (hay ${confirmed.length}).`,
            cta: "Cerrar inscripciones",
          }}
        />
      )}
      {isAdmin && t.status === "registration_closed" && confirmed.length >= MIN_PLAYERS && (
        <FabAction
          icon="play" label="Iniciar torneo" action={generateRound.bind(null, id)}
          confirm={{
            title: "¿Iniciar el torneo?",
            text: `Se empareja la ronda 1 al azar entre los ${confirmed.length} jugadores${confirmed.length % 2 ? " (uno tendrá bye)" : ""}. Después ya no se podrá editar, cancelar ni cambiar inscritos.`,
            cta: "Iniciar",
          }}
        />
      )}
      {isAdmin && view.canAdvance && current && (
        <FabAction
          icon="next" label={`Generar ronda ${current.number + 1}`} action={generateRound.bind(null, id)}
          confirm={{
            title: `¿Generar la ronda ${current.number + 1}?`,
            text: "Se empareja por puntos, sin repetir rivales; si hay número impar, el bye va al peor clasificado que aún no lo haya tenido. No hay empates: cada partida tiene un ganador.",
            cta: "Generar ronda",
          }}
        />
      )}
      {isAdmin && view.swissFinished && (
        <FabAction
          icon={top ? "next" : "check"} label={top ? `Pasar al top ${top}` : "Finalizar torneo"} action={closeSwiss.bind(null, id)}
          confirm={top ? {
            title: `¿Pasar al top ${top}?`,
            text: `La clasificación del suizo queda fija y se emparejan los ${top} primeros por posición (1.º contra ${top}.º…). Después el top avanza solo y la final cierra el torneo.`,
            cta: `Pasar al top ${top}`,
          } : {
            title: "¿Finalizar el torneo?",
            text: "Las posiciones finales serán las de la clasificación del suizo y el torneo pasará a Finalizados.",
            cta: "Finalizar",
          }}
        />
      )}
    </div>
  );
}
