"use client";

import { AlertTriangle, ChevronLeft, CloudOff, RefreshCw, Trophy, Wifi, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ActionState } from "@/app/actions";
import { AdminResult } from "@/app/(app)/torneos/[id]/AdminResult";
import { Standings } from "@/app/(app)/torneos/[id]/Standings";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { FabAction } from "@/components/FabAction";
import { RoundMatches } from "@/components/RoundMatches";
import { StatusPill } from "@/components/StatusPill";
import { tabClass } from "@/components/TabBar";
import { Empty, Notice, buttonClass, linkClass } from "@/components/ui";
import { formatRelative } from "@/lib/datetime";
import type { OfflineOpBody } from "@/lib/domain/offlineTournament";
import { listOffline, deleteOffline, type OfflineTournament } from "@/lib/offline/store";
import {
  NoConnectionError, cacheOfflineScreen, discardPending, enqueue, finishOffline, localState, offlineHref, syncOffline,
} from "@/lib/offline/sync";
import { buildTournamentView, type TournamentMatch, type TournamentRound, type TournamentView } from "@/lib/tournament";
import { planCloseSwiss, planNextRound, planRepair } from "@/lib/tournament-plan";

const STAGE: Record<number, string> = { 1: "Final", 2: "Semifinales", 4: "Cuartos de final", 8: "Octavos de final" };
const stageName = (r: TournamentRound) => STAGE[r.matches.length] ?? `Ronda ${r.number}`;

const message = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal.");

/** ¿Hay red? navigator.onLine puede mentir (wifi sin internet): el fallo al sincronizar lo corrige. */
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  return [online, setOnline] as const;
}

/**
 * Pantalla sin conexión (RF-166 a RF-169): los torneos preparados en este teléfono y, al
 * elegir uno, su gestión completa con los datos locales. Cada acción se guarda en la cola
 * y se sincroniza sola en cuanto hay conexión.
 */
export function OfflineApp() {
  const [items, setItems] = useState<OfflineTournament[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [online, setOnline] = useOnline();
  const [syncing, setSyncing] = useState(false);

  const reload = useCallback(async () => {
    try {
      setItems(await listOffline());
    } catch (e) {
      setLoadError(message(e));
      setItems([]);
    }
  }, []);

  useEffect(() => {
    setSelected(new URLSearchParams(window.location.search).get("t"));
    void reload();
    // Con conexión, se aprovecha para guardar la versión actual de esta pantalla.
    if (navigator.onLine) void cacheOfflineScreen();
  }, [reload]);

  const select = (id: string | null) => {
    setSelected(id);
    window.history.replaceState(null, "", id ? offlineHref(id) : "/sin-conexion");
    window.scrollTo(0, 0);
  };

  const replace = (t: OfflineTournament) => setItems((list) => (list ?? []).map((x) => (x.id === t.id ? t : x)));

  const sync = useCallback(async (id: string) => {
    setSyncing(true);
    try {
      replace(await syncOffline(id));
      setOnline(true);
    } catch (e) {
      if (e instanceof NoConnectionError) setOnline(false);
    } finally {
      setSyncing(false);
    }
  }, [setOnline]);

  const current = items?.find((t) => t.id === selected) ?? null;

  // Sincroniza al abrir el torneo, al recuperar la conexión y tras cada cambio.
  const pendingCount = current?.queue.length ?? 0;
  const blocked = Boolean(current?.lastError);
  useEffect(() => {
    if (current && online && !blocked) void sync(current.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, online, pendingCount, blocked, sync]);

  return (
    <main
      className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-36"
      style={{ "--fab-bottom": "calc(1rem + env(safe-area-inset-bottom))" } as React.CSSProperties}
    >
      {current ? (
        <TournamentPanel
          key={current.id} t={current} online={online} syncing={syncing}
          onBack={() => select(null)} onChange={replace} onSync={() => sync(current.id)}
          onRemoved={() => { select(null); void reload(); }}
        />
      ) : (
        <TournamentList items={items} error={loadError} online={online} onOpen={select} />
      )}
    </main>
  );
}

function ConnectionPill({ online }: { online: boolean }) {
  return online ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok/12 px-2.5 py-0.5 text-xs font-semibold text-ok">
      <Wifi aria-hidden className="size-3.5" /> Con conexión
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-semibold text-gold">
      <WifiOff aria-hidden className="size-3.5" /> Sin conexión
    </span>
  );
}

function TournamentList({ items, error, online, onOpen }: {
  items: OfflineTournament[] | null; error?: string; online: boolean; onOpen: (id: string) => void;
}) {
  return (
    <>
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-logo text-3xl font-bold tracking-tight">Sin conexión</h1>
          <ConnectionPill online={online} />
        </div>
        <p className="text-sm text-mute">
          Los torneos que preparaste en este teléfono. Gestiónalos aunque no haya red: todo se guarda aquí y se sincroniza solo al volver la conexión.
        </p>
      </header>
      {error && <Notice state={{ error }} />}
      {items === null ? (
        <p role="status" className="text-sm text-mute">Cargando…</p>
      ) : items.length === 0 ? (
        <Empty icon={CloudOff} title="Ningún torneo preparado"
          // Enlace normal, sin Link: esta pantalla puede venir de la caché de otra versión de la app.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          action={<a href="/torneos?tab=organizo" className={buttonClass("secondary")}>Ir a mis torneos</a>}>
          Con conexión, abre un torneo que organizas y pulsa «Gestionar sin conexión».
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((t) => {
            const raw = safeState(t);
            return (
              <li key={t.id}>
                <button onClick={() => onOpen(t.id)}
                  className="flex w-full flex-col gap-2 rounded-xl border border-line bg-card p-4 text-left hover:border-brand focus-visible:outline-2 focus-visible:outline-brand">
                  <span className="font-display text-lg font-bold">{raw.tournament.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-mute">
                    <StatusPill status={raw.tournament.status} />
                    {t.queue.length
                      ? <span>{t.queue.length} {t.queue.length === 1 ? "cambio" : "cambios"} sin sincronizar</span>
                      : <span>Todo sincronizado</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ver arriba: sin Link a propósito */}
      {online && <a href="/torneos" className={linkClass}><ChevronLeft aria-hidden className="size-4" /> Volver a la app</a>}
    </>
  );
}

/** El estado local, o la base si una operación guardada ya no encaja (no debería pasar). */
function safeState(t: OfflineTournament) {
  try {
    return localState(t);
  } catch {
    return t.base;
  }
}

type Tab = "ronda" | "clasificacion" | "jugadores";

function TournamentPanel({ t, online, syncing, onBack, onChange, onSync, onRemoved }: {
  t: OfflineTournament; online: boolean; syncing: boolean;
  onBack: () => void; onChange: (t: OfflineTournament) => void; onSync: () => void; onRemoved: () => void;
}) {
  const raw = useMemo(() => safeState(t), [t]);
  const view = useMemo(() => buildTournamentView(raw), [raw]);
  const { tournament: tour, current, topRounds, statusOf } = view;
  const [tab, setTab] = useState<Tab>("ronda");
  const lockLost = tour.offline_by !== t.userId && t.queue.length === 0;
  const finished = tour.status === "finished";

  /** Guarda una acción en la cola; la sincronización la lanza el efecto de OfflineApp. */
  const act = async (body: OfflineOpBody, ok: string): Promise<ActionState> => {
    try {
      onChange(await enqueue(t, body));
      return { ok };
    } catch (e) {
      return { error: message(e) };
    }
  };

  const finish = async (): Promise<ActionState> => {
    try {
      await finishOffline(t.id);
      window.location.assign(`/torneos/${t.id}`);
      return { ok: "Sincronizado. El torneo vuelve a la gestión normal." };
    } catch (e) {
      return { error: message(e) };
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "ronda", label: current ? (current.phase === "top" ? "Top cut" : `Ronda ${current.number}`) : finished ? "Top cut" : "Ronda" },
    { key: "clasificacion", label: "Clasificación" },
    { key: "jugadores", label: "Jugadores" },
  ];

  const control = (r: TournamentRound) => {
    if (lockLost) return undefined;
    // Como en línea: en el suizo, la ronda en curso; en el top, solo su fase en curso.
    const editable = (tour.status === "swiss" || tour.status === "top_cut") && r.number === tour.current_round;
    if (!editable) return undefined;
    return function OfflineControl(m: TournamentMatch) {
      if (!m.p2 || m.walkover) return null;
      const mine = m.p1.id === t.userId || m.p2.id === t.userId;
      return (
        <div className="flex flex-col gap-1">
          {mine && <p className="text-right text-xs text-mute">Juegas esta partida: pon el resultado con tu rival delante.</p>}
          <AdminResult tournamentId={tour.id} matchId={m.id} p1={m.p1.alias} p2={m.p2.alias} status={m.status}
            reported={m.p1Games !== null && m.p2Games !== null ? [m.p1Games, m.p2Games] : null} bestOf={tour.best_of} phase={r.phase}
            onSave={(a, b) => act({ kind: "result", round: r.number, table: m.table, p1: m.p1.id, p1Games: a, p2Games: b },
              m.status === "confirmed" ? "Resultado corregido." : "Resultado guardado.")} />
        </div>
      );
    };
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <button onClick={onBack} className={`${linkClass} self-start`}>
          <ChevronLeft aria-hidden className="size-4" /> Torneos sin conexión
        </button>
        <div>
          <h1 className="font-logo text-3xl font-bold tracking-tight text-balance">{tour.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={tour.status} />
            {tour.status === "swiss" && tour.swiss_rounds && (
              <span className="text-sm text-mute tabular-nums">Ronda {tour.current_round} de {tour.swiss_rounds}</span>
            )}
            {tour.status === "top_cut" && current && <span className="text-sm text-mute">{stageName(current)}</span>}
          </div>
        </div>
        <SyncCard t={t} online={online} syncing={syncing} lockLost={lockLost} onSync={onSync} onChange={onChange} onRemoved={onRemoved} finish={finish} />
        {!lockLost && <NextStep view={view} />}
      </div>

      <div role="tablist" aria-label="Secciones del torneo" className="-mx-4 flex border-b border-line px-1">
        {tabs.map((x) => (
          <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)} className={`flex-1 text-sm font-semibold ${tabClass(tab === x.key)}`}>
            {x.label}
          </button>
        ))}
      </div>

      {tab === "ronda" && (
        <section aria-label={tabs[0].label} className="flex flex-col gap-4">
          {!current && !finished && <p className="text-sm text-mute">El torneo aún no ha empezado. Inícialo con el botón de abajo.</p>}
          {current?.phase === "swiss" && (
            <>
              {view.canRepair && !lockLost && (
                <div className="self-start">
                  <ActionButton small icon="shuffle" label="Volver a emparejar"
                    action={async () => {
                      const plan = planRepair(view);
                      return "error" in plan ? plan : act({ kind: "repair", pairings: plan.pairings }, `Ronda ${current.number} emparejada de nuevo.`);
                    }}
                    confirm={{ text: "Se empareja de nuevo la ronda con los jugadores activos. Solo se puede mientras no haya resultados.", cta: "Volver a emparejar" }} />
                </div>
              )}
              <RoundMatches round={current} me={t.userId} statusOf={statusOf} control={control(current)} />
            </>
          )}
          {(current?.phase === "top" || finished) && topRounds.map((r) => (
            <div key={r.number} className="flex flex-col gap-2">
              <h2 className="flex items-baseline justify-between font-display text-lg font-bold">
                {stageName(r)} <span className="text-sm font-normal text-mute tabular-nums">{r.confirmed}/{r.matches.length}</span>
              </h2>
              <RoundMatches round={r} me={t.userId} statusOf={statusOf} control={control(r)} />
            </div>
          ))}
          {finished && topRounds.length === 0 && <p className="text-sm text-mute">Torneo terminado sin top: mira las posiciones en Clasificación.</p>}
        </section>
      )}

      {tab === "clasificacion" && (
        <section aria-label="Clasificación" className="flex flex-col gap-6">
          {finished && <FinalStandings view={view} />}
          <div className="flex flex-col gap-2">
            {finished && <h2 className="font-display text-lg font-bold">Fase suiza</h2>}
            {view.standings.length
              ? <Standings rows={view.standings} topCut={tour.top_cut ?? 0} me={t.userId} statusOf={statusOf} links={false} />
              : <p className="text-sm text-mute">La clasificación aparece con el primer resultado confirmado.</p>}
          </div>
        </section>
      )}

      {tab === "jugadores" && (
        <section aria-label="Jugadores" className="flex flex-col gap-3">
          {(tour.status === "swiss" || tour.status === "top_cut") && !lockLost && (
            <p className="text-sm text-mute">Retirar o descalificar a un jugador lo saca de los emparejamientos; si tiene una partida abierta, la gana su rival por abandono.</p>
          )}
          <ol className="divide-y divide-line border-y border-line">
            {view.registrations.filter((r) => r.status !== "waitlist").map((r) => (
              <li key={r.player.id} className="flex flex-col gap-2 py-2">
                <div className="flex min-h-11 items-center gap-3">
                  <Avatar alias={r.player.alias} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-semibold ${r.status === "confirmed" ? "" : "text-mute line-through decoration-1"}`}>{r.player.alias}</span>
                    {r.status === "dropped" && <span className="block text-xs text-mute">Retirado</span>}
                    {r.status === "disqualified" && <span className="block text-xs text-danger">Descalificado</span>}
                  </span>
                </div>
                {(tour.status === "swiss" || tour.status === "top_cut") && r.status === "confirmed" && !lockLost && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <ActionButton small icon="cancel" variant="secondary" label="Retirar"
                      action={() => act({ kind: "drop", player: r.player.id, disqualify: false }, `${r.player.alias} retirado.`)}
                      confirm={{ text: `¿Retirar a ${r.player.alias}? Deja de emparejarse y, si tiene una partida abierta, la gana su rival.`, cta: "Retirar" }} />
                    <ActionButton small icon="cancel" variant="danger-outline" label="Descalificar"
                      action={() => act({ kind: "drop", player: r.player.id, disqualify: true }, `${r.player.alias} descalificado.`)}
                      confirm={{ text: `¿Descalificar a ${r.player.alias}? Igual que retirarlo, pero queda marcado como descalificado.`, cta: "Descalificar" }} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {!lockLost && <MainAction view={view} act={act} online={online} finish={finish} />}
    </>
  );
}

/** Estado de la sincronización y, si algo falló, cómo seguir. */
function SyncCard({ t, online, syncing, lockLost, onSync, onChange, onRemoved, finish }: {
  t: OfflineTournament; online: boolean; syncing: boolean; lockLost: boolean;
  onSync: () => void; onChange: (t: OfflineTournament) => void; onRemoved: () => void; finish: () => Promise<ActionState>;
}) {
  const n = t.queue.length;
  let body: ReactNode;
  if (t.lastError) {
    body = (
      <div className="flex flex-col gap-3">
        <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>El servidor no aceptó un cambio: {t.lastError.message}</span>
        </p>
        <p className="text-sm text-mute">
          {n ? `Quedan ${n} ${n === 1 ? "cambio" : "cambios"} sin sincronizar. ` : ""}
          Reintenta o descártalos y sigue con los datos del servidor.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`} disabled={syncing} onClick={() => onChange({ ...t, lastError: null })}>
            <RefreshCw aria-hidden className="size-4" /> Reintentar
          </button>
          <ActionButton small icon="trash" variant="danger-outline" label="Descartar cambios"
            action={async () => {
              try { onChange(await discardPending(t.id)); return { ok: "Cambios descartados." }; } catch (e) { return { error: message(e) }; }
            }}
            confirm={{ text: `Se borran del teléfono los ${n} cambios sin sincronizar y se cargan los datos del servidor. No se puede deshacer.`, cta: "Descartar" }} />
        </div>
      </div>
    );
  } else if (lockLost) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-sm">Ya no gestionas este torneo sin conexión: lo terminaste desde otro sitio o lo quitó un admin. Sigue gestionándolo en la app.</p>
        <div className="flex flex-wrap gap-2">
          <a href={`/torneos/${t.id}`} className={`${buttonClass()} min-h-11 px-3 text-sm`}>Abrir el torneo</a>
          <ActionButton small icon="trash" variant="secondary" label="Quitar del teléfono"
            action={async () => { await deleteOffline(t.id); onRemoved(); return { ok: "Quitado." }; }} />
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-sm">
          {!online
            ? n ? <><b>{n} {n === 1 ? "cambio guardado" : "cambios guardados"}</b> en el teléfono. Se sincronizarán solos al volver la conexión.</> : "Todo lo que hagas se guarda en el teléfono."
            : syncing ? "Sincronizando…"
              : n ? `${n} ${n === 1 ? "cambio" : "cambios"} por sincronizar.`
                : <>Todo sincronizado{t.syncedAt ? ` (${formatRelative(t.syncedAt)})` : ""}. Los jugadores ya ven los resultados.</>}
        </p>
        {online && (
          <div className="flex flex-wrap gap-2">
            {n > 0 && (
              <button className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`} disabled={syncing} onClick={onSync}>
                <RefreshCw aria-hidden className="size-4" /> Sincronizar ahora
              </button>
            )}
            <ActionButton small icon="check" variant="secondary" label="Terminar sin conexión" action={finish}
              confirm={{ text: "Se sincroniza todo y el torneo vuelve a la gestión normal: los jugadores podrán reportar sus resultados otra vez.", cta: "Terminar" }} />
          </div>
        )}
      </div>
    );
  }
  return (
    <section aria-label="Sincronización" className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-mute">Sincronización</h2>
        <ConnectionPill online={online} />
      </div>
      {body}
    </section>
  );
}

function NextStep({ view }: { view: TournamentView }) {
  const { tournament: t, current } = view;
  const pending = current ? current.matches.length - current.confirmed : 0;
  const top = t.top_cut ?? 0;
  let text: string | null = null;
  if (t.status === "registration_closed") text = `Inscripciones cerradas con ${view.confirmed.length} jugadores. Pulsa «Iniciar torneo» para emparejar la ronda 1.`;
  else if (view.swissFinished) text = top ? `Fase suiza terminada: pulsa «Pasar al top ${top}».` : "Fase suiza terminada: pulsa «Finalizar torneo».";
  else if (pending > 0) text = pending === 1 ? "Falta 1 partida por confirmar." : `Faltan ${pending} partidas por confirmar.`;
  else if (view.canAdvance) text = "Ronda completa: ya puedes generar la siguiente.";
  else if (t.status === "finished") text = "Torneo finalizado. Sincroniza y termina el modo sin conexión para que todos vean el resultado.";
  if (!text) return null;
  return (
    <p className="rounded-xl border border-brand/30 bg-brand-solid/5 p-4 text-sm">
      <span className="mb-1 block text-xs font-semibold text-mute">Siguiente paso</span>
      {text}
    </p>
  );
}

function FinalStandings({ view }: { view: TournamentView }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-bold">Posiciones finales</h2>
      <ol className="divide-y divide-line rounded-xl border border-line">
        {view.finalStandings.map((r) => (
          <li key={r.player.id} className="flex min-h-12 items-center gap-3 px-4 py-2">
            <span className={`w-8 font-display text-lg font-bold tabular-nums ${r.finalPosition === 1 ? "text-gold" : "text-mute"}`}>{r.finalPosition}.º</span>
            <Avatar alias={r.player.alias} size={32} />
            <span className="min-w-0 flex-1 truncate font-semibold">{r.player.alias}</span>
            {r.finalPosition === 1 && <Trophy aria-label="Campeón" className="size-5 text-gold" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Acción principal de cada momento, en el botón flotante. */
function MainAction({ view, act, online, finish }: {
  view: TournamentView; act: (b: OfflineOpBody, ok: string) => Promise<ActionState>;
  online: boolean; finish: () => Promise<ActionState>;
}) {
  const { tournament: t, current, confirmed } = view;
  const top = t.top_cut ?? 0;
  const next = async () => {
    const plan = planNextRound(view);
    return "error" in plan ? plan : act({ kind: "round", ...plan }, plan.number === 1 ? "¡Torneo iniciado! Ronda 1 emparejada." : `Ronda ${plan.number} emparejada.`);
  };
  if (t.status === "registration_closed") {
    return (
      <FabAction icon="play" label="Iniciar torneo" action={next}
        confirm={{
          title: "¿Iniciar el torneo?",
          text: `Se empareja la ronda 1 al azar entre los ${confirmed.length} jugadores${confirmed.length % 2 ? " (uno tendrá bye)" : ""}.`,
          cta: "Iniciar",
        }} />
    );
  }
  if (view.canAdvance && current) {
    return (
      <FabAction icon="next" label={`Generar ronda ${current.number + 1}`} action={next}
        confirm={{
          title: `¿Generar la ronda ${current.number + 1}?`,
          text: "Se empareja por puntos, sin repetir rivales; si hay número impar, el bye va al peor clasificado que aún no lo haya tenido.",
          cta: "Generar ronda",
        }} />
    );
  }
  if (view.swissFinished) {
    const close = async () => {
      const plan = planCloseSwiss(view);
      return "error" in plan ? plan : act({ kind: "close_swiss", ranking: plan.ranking, pairings: plan.pairings },
        plan.top ? `¡Top ${plan.top} emparejado!` : "Torneo finalizado.");
    };
    return (
      <FabAction icon={top ? "next" : "check"} label={top ? `Pasar al top ${top}` : "Finalizar torneo"} action={close}
        confirm={top ? {
          title: `¿Pasar al top ${top}?`,
          text: `La clasificación del suizo queda fija y se emparejan los ${top} primeros por posición. Después el top avanza solo y la final cierra el torneo.`,
          cta: `Pasar al top ${top}`,
        } : {
          title: "¿Finalizar el torneo?",
          text: "Las posiciones finales serán las de la clasificación del suizo.",
          cta: "Finalizar",
        }} />
    );
  }
  if (t.status === "finished" && online) {
    return (
      <FabAction icon="check" label="Sincronizar y terminar" action={finish}
        confirm={{ title: "¿Terminar el modo sin conexión?", text: "Se sincroniza todo y el torneo vuelve a la gestión normal.", cta: "Terminar" }} />
    );
  }
  return null;
}
