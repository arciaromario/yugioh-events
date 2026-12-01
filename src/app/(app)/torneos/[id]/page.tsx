import { Pencil } from "lucide-react";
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
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament } from "@/lib/tournament";
import {
  cancelTournament, closeRegistration, generateRound, publishTournament, removePlayer, reopenRegistration,
} from "./actions";
import { AddPlayer } from "./AddPlayer";
import { ReserveButton } from "./ReserveButton";
import { RoundMatches } from "./Rounds";
import { Standings } from "./Standings";
import { StructureForm } from "./StructureForm";


export default async function TorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  const view = await loadTournament(supabase, id);
  if (!view) notFound();

  const { tournament: t, confirmed, waitlist, rounds, standings, current } = view;
  const isAdmin = profile?.role === "admin";
  const preStart = ["draft", "published", "registration_closed"].includes(t.status);
  const started = rounds.length > 0;
  const mine = view.registrations.find((r) => r.player.id === user?.id);
  const open = t.status === "published" && new Date(t.registration_deadline) > new Date();
  const proposal = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length) : null;
  const pendingInRound = current ? current.matches.length - current.confirmed : 0;

  // Torneo en curso: pestañas Ronda 1…N, Clasificación e Info (con la gestión).
  const ordered = [...rounds].sort((a, b) => a.number - b.number);
  const tabs = [
    ...ordered.map((r) => ({
      key: `r${r.number}`,
      label: r.phase === "top" ? "Top cut" : `Ronda ${r.number}`,
      href: `/torneos/${id}?tab=r${r.number}`,
      hint: r.confirmed < r.matches.length ? `${r.confirmed}/${r.matches.length}` : undefined,
    })),
    { key: "clasificacion", label: "Clasificación", href: `/torneos/${id}?tab=clasificacion` },
    { key: "info", label: "Info", href: `/torneos/${id}?tab=info` },
  ];
  const defaultTab = `r${current?.number ?? ordered.at(-1)?.number ?? 1}`;
  const tab = tabs.some((x) => x.key === tabParam) ? tabParam! : defaultTab;
  const shownRound = tab.startsWith("r") ? ordered.find((r) => `r${r.number}` === tab) : undefined;
  const showInfo = !started || tab === "info";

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
        <h1 className="font-display text-3xl font-bold tracking-tight">{t.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusPill status={t.status} />
          {t.status === "swiss" && t.swiss_rounds && (
            <span className="text-sm text-mute tabular-nums">Ronda {t.current_round} de {t.swiss_rounds}</span>
          )}
        </div>
      </div>

      {/* Pestañas del torneo en curso: todo su contenido va debajo */}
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
            ? `${t.swiss_rounds} rondas suizas${t.top_cut ? ` + top ${t.top_cut}` : ""}`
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
              <p className="text-sm text-mute">Inscripciones cerradas con {confirmed.length} jugadores. Ajusta la estructura si quieres y pulsa Iniciar torneo.</p>
              <StructureForm id={id} players={confirmed.length} rounds={t.swiss_rounds ?? 3} top={t.top_cut ?? 0} />
            </>
          )}
          {preStart && (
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
          )}
          {t.status !== "draft" && preStart && <AddPlayer id={id} candidates={candidates} />}
        </section>
      )}

      {/* Reserva de puesto */}
      {preStart && <ReserveButton tournamentId={t.id} open={open} mine={mine?.status} spotsLeft={Math.max(0, t.capacity - confirmed.length)} />}

      {/* Torneo en curso, por pestañas */}

      {shownRound && (
        <section aria-label={tabs.find((x) => x.key === tab)?.label} className="flex flex-col gap-3">
          {isAdmin && t.status === "swiss" && current?.number === shownRound.number && (
            <p className="text-sm">
              {view.swissFinished
                ? <>Fase suiza terminada. <span className="text-mute">El top cut llegará en la próxima entrega; la clasificación queda fija.</span></>
                : pendingInRound > 0
                  ? <>Faltan <b>{pendingInRound}</b> {pendingInRound === 1 ? "partida" : "partidas"} por confirmar. <span className="text-mute">Puedes confirmar tú cualquier resultado.</span></>
                  : <>Ronda completa. Ya puedes generar la siguiente.</>}
            </p>
          )}
          <RoundMatches tournamentId={id} round={shownRound} me={user?.id} isAdmin={isAdmin && t.status === "swiss"} bestOf={t.best_of} />
        </section>
      )}

      {started && tab === "clasificacion" && (
        standings.length > 0
          ? <Standings rows={standings} topCut={t.top_cut ?? 0} me={user?.id} />
          : <p className="text-sm text-mute">La clasificación aparece con el primer resultado confirmado.</p>
      )}

      {/* Inscritos (antes de empezar, o en Info) */}
      {showInfo && (
        <section aria-labelledby="sec-inscritos" className="flex flex-col gap-3">
          <h2 id="sec-inscritos" className="font-display text-xl font-bold tracking-tight">
            Inscritos <span className="text-mute tabular-nums">{confirmed.length}/{t.capacity}</span>
          </h2>
          {confirmed.length === 0 ? (
            <p className="text-sm text-mute">Aún no hay inscritos.</p>
          ) : (
            <ol className="divide-y divide-line border-y border-line">
              {confirmed.map((r, i) => (
                <li key={r.player.id} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="w-5 text-right text-sm text-mute tabular-nums">{i + 1}</span>
                  <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.player.alias}</span>
                    {r.deck && <span className="block truncate text-xs text-mute">{r.deck}</span>}
                  </span>
                  <span className="text-sm text-mute tabular-nums">{r.player.elo}</span>
                  {isAdmin && preStart && (
                    <ActionButton
                      small icon="trash" variant="danger-outline" label="Quitar"
                      action={removePlayer.bind(null, id, r.player.id)}
                      confirm={{ text: `¿Quitar a ${r.player.alias} del torneo?`, cta: "Quitar" }}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
          {waitlist.length > 0 && (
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
      {isAdmin && t.status === "registration_closed" && (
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
            text: "Se empareja por puntos, sin repetir rivales; si hay número impar, el bye va al peor clasificado que aún no lo haya tenido.",
            cta: "Generar ronda",
          }}
        />
      )}
    </div>
  );
}
