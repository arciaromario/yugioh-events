"use client";

import {
  ChevronDown, ChevronUp, Coins, Dices, Flag, Gamepad2, History, LogOut, Minus, MoreHorizontal, Pause, Play, Plus,
  Redo2, RotateCcw, Save, Smartphone, Timer, Undo2, Users, WifiOff, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import {
  DEFAULT_LP, DEFAULT_ROUND_MINUTES, formatClock, other, parseAmount, replay, timerLeft, winsNeeded,
  type ManagerEvent, type ManagerState, type Side,
} from "@/lib/domain/duelManager";
import { buildSummary } from "@/lib/domain/duelSummary";
import { abandonManager, finishManagerAuto, reportFromManager, reportOneDevice, saveSummary, startManager } from "./actions";
import { clearLocal, readLocal, useLocalLog, useRemoteLog, type DuelEventRow, type LocalSave } from "./useManagerLog";

/** La partida del gestor: un duelo o una partida de torneo (RF-110); null en la calculadora libre (RF-111). */
export interface ManagerDuel {
  kind: "duel" | "tournament";
  /** Pantalla a la que se vuelve: el duelo o Mi partida. */
  back: string;
  /** Contexto bajo el título: «Liga de diciembre · Ronda 2 · Mesa 3». */
  context?: string;
  matchId: string;
  bestOf: 1 | 3;
  /** [player1, player2] = [quien retó, el retado]. */
  players: [{ id: string; alias: string }, { id: string; alias: string }];
  me: Side;
}

type Push = (e: ManagerEvent) => void;

/**
 * Gestor de duelo (RF-101 a RF-108, RF-111 y RF-112). Ocupa toda la pantalla, encima de
 * la barra de la app. Primero se elige el modo; con dos móviles se une al que abrió el rival.
 */
export function DuelManager({ duel, session, initialEvents }: {
  duel: ManagerDuel | null;
  session: { startingLp: number } | null;
  initialEvents: DuelEventRow[];
}) {
  const matchId = duel?.matchId ?? null;
  const [mode, setMode] = useState<"one" | "two" | null>(session ? "two" : null);
  const [local, setLocal] = useState<LocalSave | null>(null);
  const [checked, setChecked] = useState(false);

  // Una partida con un solo móvil a medias se recupera sola (RF-108).
  useEffect(() => {
    if (!session) {
      const saved = readLocal(matchId);
      if (saved) { setLocal(saved); setMode("one"); }
    }
    setChecked(true);
  }, [matchId, session]);

  // Que no se apague la pantalla mientras se juega.
  useEffect(() => {
    if (!mode) return;
    let lock: { release: () => Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = () => { void nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    ask();
    const onVisible = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); void lock?.release().catch(() => {}); };
  }, [mode]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      {!checked ? null : mode === "two" && duel ? (
        <TwoPhones duel={duel} startLp={session?.startingLp ?? local?.startLp ?? DEFAULT_LP} initialEvents={initialEvents} />
      ) : mode === "one" && local ? (
        <OnePhone duel={duel} save={local} />
      ) : (
        <Setup duel={duel} onStart={(m, save) => { setLocal(save); setMode(m); }} />
      )}
    </div>
  );
}

/* ───────────────────────── Inicio ───────────────────────── */

function Setup({ duel, onStart }: { duel: ManagerDuel | null; onStart: (m: "one" | "two", save: LocalSave) => void }) {
  const router = useRouter();
  const [lp, setLp] = useState(String(DEFAULT_LP));
  const [bestOf, setBestOf] = useState<1 | 3>(duel?.bestOf ?? 3);
  const [state, setState] = useState<{ error?: string }>();
  const [busy, setBusy] = useState(false);
  const startLp = Number(lp);
  const lpOk = Number.isInteger(startLp) && startLp >= 100 && startLp <= 99_999;
  const back = duel ? duel.back : "/duelos";

  const start = async (m: "one" | "two") => {
    if (!lpOk) return setState({ error: "Los LP iniciales tienen que estar entre 100 y 99.999." });
    const save: LocalSave = { startLp, bestOf, events: [] };
    if (m === "two" && duel) {
      setBusy(true);
      const r = await startManager(duel.matchId, duel.back, startLp);
      setBusy(false);
      if (r?.error) return setState(r);
      router.refresh(); // la página vuelve con la sesión creada (o la del rival, si se adelantó)
    }
    onStart(m, save);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 overflow-y-auto px-4 py-6">
      <div className="flex items-center gap-2">
        <Gamepad2 aria-hidden className="size-6 text-brand" />
        <h1 className="font-display text-2xl font-bold">{duel ? (duel.kind === "tournament" ? "Gestor de partida" : "Gestor de duelo") : "Calculadora libre"}</h1>
      </div>
      <p className="-mt-3 text-mute">
        {duel
          ? `${duel.context ? `${duel.context}. ` : ""}${duel.players[0].alias} contra ${duel.players[1].alias} · Bo${duel.bestOf}. Si sales sin terminar no se guarda nada.`
          : "Para una partida casual: no cuenta para el Elo ni se guarda en el historial."}
      </p>

      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          LP iniciales
          <input value={lp} onChange={(e) => setLp(e.target.value)} inputMode="numeric" className={inputClass} aria-invalid={!lpOk} />
        </label>
        {!duel && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Formato</legend>
            <div className="grid grid-cols-2 gap-2">
              {([3, 1] as const).map((v) => (
                <label key={v} className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-line font-display text-lg font-bold has-checked:border-brand has-checked:bg-brand-solid/8 has-focus-visible:outline-2 has-focus-visible:outline-brand">
                  <input type="radio" name="bo" className="sr-only" checked={bestOf === v} onChange={() => setBestOf(v)} /> Bo{v}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <ModeButton icon={Smartphone} title="Un solo móvil en la mesa"
          text={duel ? "Pantalla partida, la mitad del rival girada. Funciona sin conexión. Al terminar, tu rival confirma el resultado desde su móvil o lo cierra un admin." : "Pantalla partida, la mitad del rival girada. Funciona sin conexión."}
          onClick={() => start("one")} disabled={busy} />
        {duel && (
          <ModeButton icon={Users} title="Cada uno en su móvil"
            text="Los dos veis lo mismo al momento. Si los dos activáis el guardado automático, el resultado se guarda solo al terminar."
            onClick={() => start("two")} disabled={busy} />
        )}
      </div>
      <Notice state={state} />
      <button type="button" onClick={() => router.push(back)} className={buttonClass("secondary")}>Volver</button>
    </div>
  );
}

function ModeButton({ icon: Icon, title, text, onClick, disabled }: {
  icon: typeof Smartphone; title: string; text: string; onClick: () => void; disabled: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="flex min-h-20 items-start gap-3 rounded-xl border border-line bg-card px-4 py-3 text-left hover:border-brand disabled:opacity-50">
      <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-brand" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-mute">{text}</span>
      </span>
    </button>
  );
}

/* ───────────────────────── Modos ───────────────────────── */

function OnePhone({ duel, save }: { duel: ManagerDuel | null; save: LocalSave }) {
  const { events, push } = useLocalLog(duel?.matchId ?? null, save);
  const state = useMemo(() => replay(events, { bestOf: save.bestOf, startLp: save.startLp, confirmsNeeded: 1 }), [events, save]);
  const names: [string, string] = duel ? [duel.players[0].alias, duel.players[1].alias] : ["Jugador 1", "Jugador 2"];
  const me: Side = duel?.me ?? 0;
  return <Board state={state} push={push} names={names} me={me} mode="one" duel={duel} />;
}

function TwoPhones({ duel, startLp, initialEvents }: { duel: ManagerDuel; startLp: number; initialEvents: DuelEventRow[] }) {
  const [closed, setClosed] = useState(false);
  const ids: [string, string] = useMemo(() => [duel.players[0].id, duel.players[1].id], [duel.players]);
  const { events, push, syncing, offline } = useRemoteLog(duel.matchId, ids, duel.me, initialEvents, () => setClosed(true));
  const state = useMemo(() => replay(events, { bestOf: duel.bestOf, startLp, confirmsNeeded: 2 }), [events, duel.bestOf, startLp]);
  const names: [string, string] = [duel.players[0].alias, duel.players[1].alias];
  if (closed) {
    return (
      <Ended title="El gestor se cerró" text={`${names[other(duel.me)]} salió del gestor. No se guardó nada: la partida sigue sin resultado.`}
        href={duel.back} />
    );
  }
  return <Board state={state} push={push} names={names} me={duel.me} mode="two" duel={duel} syncing={syncing} offline={offline} />;
}

function Ended({ title, text, href }: { title: string; text: string; href: string }) {
  const router = useRouter();
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="text-mute">{text}</p>
      <button type="button" className={buttonClass()} onClick={() => router.push(href)}>Volver</button>
    </div>
  );
}

/* ───────────────────────── Mesa ───────────────────────── */

function Board({ state, push, names, me, mode, duel, syncing, offline }: {
  state: ManagerState; push: Push; names: [string, string]; me: Side; mode: "one" | "two";
  duel: ManagerDuel | null; syncing?: boolean; offline?: boolean;
}) {
  const [sheet, setSheet] = useState<"menu" | "history" | null>(null);
  const top = other(me);
  const vibrate = () => { try { navigator.vibrate?.(15); } catch { /* sin vibración */ } };
  const act: Push = (e) => { vibrate(); push(e); };

  if (state.winner !== null) return <Finish state={state} names={names} me={me} mode={mode} duel={duel} />;

  return (
    <>
      <PlayerPanel side={top} state={state} name={names[top]} push={act} flipped={mode === "one"} />
      <MiddleBar state={state} push={act} names={names} me={me} mode={mode} onMenu={() => setSheet("menu")}
        onHistory={() => setSheet("history")} syncing={syncing} offline={offline} />
      <PlayerPanel side={me} state={state} name={names[me]} push={act} />
      {sheet && (
        <Sheet title={sheet === "menu" ? "Opciones" : "Historial de la partida"} onClose={() => setSheet(null)}>
          {sheet === "menu"
            ? <Menu state={state} push={act} names={names} me={me} mode={mode} duel={duel} onDone={() => setSheet(null)} />
            : <HistoryList state={state} names={names} />}
        </Sheet>
      )}
    </>
  );
}

const STEPS = [100, 500, 1000];

function PlayerPanel({ side, state, name, push, flipped }: {
  side: Side; state: ManagerState; name: string; push: Push; flipped?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [typing, setTyping] = useState(false);
  const lp = state.lp[side];
  const need = winsNeeded(state.bestOf);
  const apply = (n: number) => push({ k: "lp", side, delta: adding ? n : -n });
  const modeToggle = (
    <button type="button" onClick={() => setAdding((a) => !a)} aria-pressed={adding}
      aria-label={adding ? "Modo sumar: pulsa para restar" : "Modo restar: pulsa para sumar"}
      className={`${PAD} min-w-12 shrink-0 ${adding ? "border-ok text-ok" : "text-danger"}`}>
      {adding ? <Plus aria-hidden className="size-5" /> : <Minus aria-hidden className="size-5" />}
    </button>
  );

  return (
    <section aria-label={`${name}: ${lp} LP`}
      className={`flex min-h-0 flex-1 flex-col justify-between gap-2 px-4 py-3 ${flipped ? "rotate-180" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-semibold">{name}</span>
        <span className="flex items-center gap-1" aria-label={`${state.score[side]} partidas ganadas de ${need}`}>
          {Array.from({ length: need }, (_, i) => (
            <span key={i} aria-hidden className={`size-3 rounded-full border-2 ${i < state.score[side] ? "border-brand bg-brand-solid" : "border-line"}`} />
          ))}
        </span>
      </div>

      <p aria-live="polite" className={`text-center font-display text-7xl font-bold tabular-nums leading-none ${lp === 0 ? "text-danger" : ""}`}>
        {lp}
      </p>

      {typing ? (
        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const n = parseAmount(amount);
          // La cantidad escrita sigue el modo (+/−): el teclado numérico del móvil no tiene signo menos.
          if (n !== null) { apply(Math.abs(n)); setAmount(""); setTyping(false); }
        }}>
          {modeToggle}
          <input autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric"
            aria-label={`Cantidad que ${adding ? "sumar a" : "restar a"} ${name}`} placeholder={adding ? "Sumar" : "Restar"}
            className={`${inputClass} min-w-0 text-center text-lg`} />
          <button className={buttonClass()} disabled={parseAmount(amount) === null}>{adding ? "Sumar" : "Restar"}</button>
          <button type="button" className={buttonClass("secondary")} onClick={() => setTyping(false)} aria-label="Cerrar teclado"><X aria-hidden className="size-5" /></button>
        </form>
      ) : (
        <div className="grid grid-cols-5 gap-2">
          {modeToggle}
          {STEPS.map((n) => (
            <button key={n} type="button" onClick={() => apply(n)} className={`${PAD} font-display font-bold tabular-nums`}
              aria-label={`${adding ? "Sumar" : "Restar"} ${n} a ${name}`}>
              {adding ? "+" : "−"}{n}
            </button>
          ))}
          <button type="button" onClick={() => setTyping(true)} className={`${PAD} text-sm font-semibold`} aria-label={`Otra cantidad para ${name}`}>
            123
          </button>
          <button type="button" onClick={() => push({ k: "half", side })} className={`${PAD} col-span-5 text-sm font-semibold`}>
            Mitad de LP
          </button>
        </div>
      )}
    </section>
  );
}

const PAD = "inline-flex min-h-12 items-center justify-center rounded-lg border border-line bg-card active:bg-brand-solid/10";
const TOOL = "inline-flex size-11 items-center justify-center rounded-lg text-ink hover:bg-card disabled:opacity-40";

function MiddleBar({ state, push, names, me, mode, onMenu, onHistory, syncing, offline }: {
  state: ManagerState; push: Push; names: [string, string]; me: Side; mode: "one" | "two";
  onMenu: () => void; onHistory: () => void; syncing?: boolean; offline?: boolean;
}) {
  const now = useNow(state.timer.runningSince !== null);
  const left = timerLeft(state.timer, now);
  const running = state.timer.runningSince !== null;
  const ended = useRef(false);
  useEffect(() => {
    if (left <= 0 && running && !ended.current) {
      ended.current = true;
      try { navigator.vibrate?.([300, 100, 300]); } catch { /* sin vibración */ }
    }
    if (left > 0) ended.current = false;
  }, [left, running]);

  return (
    <div className="border-y border-line bg-card px-2 py-1.5">
      {state.proposal ? (
        <Proposal state={state} push={push} names={names} me={me} mode={mode} />
      ) : (
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center" role="group" aria-label={`Turno ${state.turn}`}>
            <button type="button" className={TOOL} onClick={() => push({ k: "turn", delta: -1 })} aria-label="Turno anterior" disabled={state.turn <= 1}>
              <ChevronDown aria-hidden className="size-5" />
            </button>
            <span className="min-w-12 text-center text-sm font-semibold tabular-nums">T{state.turn}</span>
            <button type="button" className={TOOL} onClick={() => push({ k: "turn", delta: 1 })} aria-label="Turno siguiente">
              <ChevronUp aria-hidden className="size-5" />
            </button>
          </div>

          <button type="button" onClick={() => push({ k: "timer", action: running ? "pause" : "start" })}
            aria-label={`${running ? "Pausar" : "Arrancar"} el tiempo de ronda. Quedan ${formatClock(left)}`}
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold tabular-nums hover:bg-bg ${left <= 0 ? "text-danger" : left < 5 * 60_000 ? "text-gold" : ""}`}>
            {running ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />} {formatClock(left)}
          </button>
          {left <= 0 && <span role="alert" className="sr-only">Se acabó el tiempo de ronda</span>}

          <div className="flex items-center">
            <button type="button" className={TOOL} disabled={!state.canUndo} onClick={() => push({ k: "undo" })} aria-label="Deshacer">
              <Undo2 aria-hidden className="size-5" />
            </button>
            <button type="button" className={TOOL} disabled={!state.canRedo} onClick={() => push({ k: "redo" })} aria-label="Rehacer">
              <Redo2 aria-hidden className="size-5" />
            </button>
            <button type="button" className={TOOL} onClick={onHistory} aria-label="Historial"><History aria-hidden className="size-5" /></button>
            <button type="button" className={TOOL} onClick={onMenu} aria-label="Moneda, dado y más opciones"><MoreHorizontal aria-hidden className="size-5" /></button>
          </div>
        </div>
      )}
      {(state.coin || state.dice || offline || (mode === "two" && syncing)) && !state.proposal && (
        <p className="flex flex-wrap items-center justify-center gap-x-3 pb-1 text-xs text-mute" aria-live="polite">
          {state.coin && <span><Coins aria-hidden className="inline size-3.5" /> Moneda: {state.coin.result}</span>}
          {state.dice && <span><Dices aria-hidden className="inline size-3.5" /> Dado: {state.dice.result}</span>}
          {state.first !== null && <span>Empieza {names[state.first]}</span>}
          {offline && <span className="text-danger"><WifiOff aria-hidden className="inline size-3.5" /> Sin conexión, reintentando</span>}
        </p>
      )}
    </div>
  );
}

function useNow(ticking: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  return now;
}

/** Fin de una partida (RF-106): la app propone el ganador y se confirma. */
function Proposal({ state, push, names, me, mode }: { state: ManagerState; push: Push; names: [string, string]; me: Side; mode: "one" | "two" }) {
  const p = state.proposal!;
  const game = state.games.length;
  const mine = state.confirms[me];
  const theirs = state.confirms[other(me)];
  const disagree = mode === "two" && mine !== null && theirs !== null && mine !== theirs;
  return (
    <div className="flex flex-col gap-2 py-1" role="alertdialog" aria-label="Fin de la partida">
      <p className="text-center font-semibold">
        {p.reason === "surrender" ? `${names[other(p.winner)]} se rinde. ` : `${names[other(p.winner)]} llega a 0 LP. `}
        ¿Victoria de {names[p.winner]}?
      </p>
      {mode === "two" && (
        <p className="text-center text-xs text-mute">
          {disagree ? "No coincidís en el ganador: revisadlo y volved a confirmar."
            : mine !== null ? `Confirmaste. Falta ${names[other(me)]}.` : theirs !== null ? `${names[other(me)]} ya confirmó.` : "Lo confirmáis los dos, cada uno en su móvil."}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={buttonClass("secondary")} onClick={() => push({ k: "game_cancel", game })}>Seguir jugando</button>
        <button type="button" className={buttonClass()} disabled={mine === p.winner}
          onClick={() => push({ k: "game_confirm", game, winner: p.winner })}>
          Victoria de {names[p.winner]}
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────── Menú e historial ───────────────────────── */

function Menu({ state, push, names, me, mode, duel, onDone }: {
  state: ManagerState; push: Push; names: [string, string]; me: Side; mode: "one" | "two"; duel: ManagerDuel | null; onDone: () => void;
}) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(String(state.timer.minutes || DEFAULT_ROUND_MINUTES));
  const [leaving, setLeaving] = useState(false);
  const [err, setErr] = useState<{ error?: string }>();
  const surrenderSides: Side[] = mode === "one" ? [0, 1] : [me];

  const leave = async () => {
    if (mode === "two" && duel) {
      const r = await abandonManager(duel.matchId, duel.back);
      if (r?.error) return setErr(r);
    } else {
      clearLocal(duel?.matchId ?? null);
    }
    router.push(duel ? duel.back : "/duelos");
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={buttonClass("secondary")} onClick={() => { push({ k: "coin", result: Math.random() < 0.5 ? "cara" : "cruz" }); onDone(); }}>
          <Coins aria-hidden className="size-4" /> Lanzar moneda
        </button>
        <button type="button" className={buttonClass("secondary")} onClick={() => { push({ k: "dice", result: 1 + Math.floor(Math.random() * 6) }); onDone(); }}>
          <Dices aria-hidden className="size-4" /> Lanzar dado
        </button>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">¿Quién empieza?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as Side[]).map((s) => (
            <button key={s} type="button" aria-pressed={state.first === s} onClick={() => { push({ k: "first", side: s }); onDone(); }}
              className={`${buttonClass("secondary")} ${state.first === s ? "border-brand" : ""}`}>{names[s]}</button>
          ))}
        </div>
      </fieldset>

      <form className="flex items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        const m = Number(minutes);
        if (Number.isInteger(m) && m > 0 && m <= 180) { push({ k: "timer", action: "reset", minutes: m }); onDone(); }
      }}>
        <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
          <span className="flex items-center gap-1.5"><Timer aria-hidden className="size-4" /> Tiempo de ronda (min)</span>
          <input value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" className={inputClass} />
        </label>
        <button className={buttonClass("secondary")}><RotateCcw aria-hidden className="size-4" /> Reiniciar</button>
      </form>

      {mode === "two" && (
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" checked={state.autosave[me]} onChange={(e) => push({ k: "autosave", on: e.target.checked })}
            className="mt-1 size-5 accent-[var(--brand-solid)]" />
          <span>
            <span className="flex items-center gap-1.5 font-semibold"><Save aria-hidden className="size-4" /> Guardar el resultado solo al terminar</span>
            <span className="block text-sm text-mute">
              Solo se activa si lo marcáis los dos. {names[other(me)]}: {state.autosave[other(me)] ? "activado" : "sin activar"}.
            </span>
          </span>
        </label>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Rendirse en esta partida</legend>
        <div className={`grid gap-2 ${surrenderSides.length === 2 ? "grid-cols-2" : ""}`}>
          {surrenderSides.map((s) => (
            <button key={s} type="button" className={buttonClass("danger-outline")} onClick={() => { push({ k: "surrender", side: s }); onDone(); }}>
              <Flag aria-hidden className="size-4" /> {mode === "one" ? `Se rinde ${names[s]}` : "Me rindo"}
            </button>
          ))}
        </div>
      </fieldset>

      {leaving ? (
        <div className="flex flex-col gap-2 rounded-lg border border-danger/40 p-3">
          <p className="text-sm">{duel ? "Se borra la partida y no se guarda nada: sigue sin resultado." : "Se borra la partida."}
            {mode === "two" && " También se cierra en el móvil de tu rival."}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={buttonClass("secondary")} onClick={() => setLeaving(false)}>No, seguir</button>
            <button type="button" className={buttonClass("danger")} onClick={leave}>Sí, salir</button>
          </div>
          <Notice state={err} />
        </div>
      ) : (
        <button type="button" className={buttonClass("danger-outline")} onClick={() => setLeaving(true)}>
          <LogOut aria-hidden className="size-4" /> Salir sin guardar
        </button>
      )}
    </div>
  );
}

function HistoryList({ state, names }: { state: ManagerState; names: [string, string] }) {
  const games = [...state.games.map((g, i) => ({ n: i + 1, log: g.log, winner: g.winner as Side | null })),
    ...(state.winner === null ? [{ n: state.games.length + 1, log: state.log, winner: null }] : [])];
  return (
    <div className="flex flex-col gap-4">
      {games.slice().reverse().map((g) => (
        <section key={g.n} aria-label={`Partida ${g.n}`}>
          <h3 className="mb-1 text-sm font-semibold">
            Partida {g.n}{g.winner !== null ? ` · ganó ${names[g.winner]}` : " · en curso"}
          </h3>
          {g.log.length === 0 ? <p className="text-sm text-mute">Sin cambios de LP.</p> : (
            <ol className="divide-y divide-line text-sm">
              {g.log.slice().reverse().map((l, i) => (
                <li key={i} className="flex justify-between gap-2 py-1.5 tabular-nums">
                  <span className="truncate">{names[l.side]}{l.half && " · mitad"}</span>
                  <span className={l.delta < 0 ? "text-danger" : "text-ok"}>{l.delta > 0 ? "+" : "−"}{Math.abs(l.delta)}</span>
                  <span className="w-16 text-right font-semibold">{l.lpAfter}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="mt-auto mb-0 max-h-[85dvh] w-full max-w-xl rounded-t-2xl border border-line bg-bg p-0 text-ink backdrop:bg-black/50 sm:mx-auto">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        <button type="button" onClick={() => ref.current?.close()} className={`${buttonClass("secondary")} min-w-11`} aria-label="Cerrar"><X aria-hidden className="size-5" /></button>
      </div>
      <div className="overflow-y-auto px-4 py-4" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>{children}</div>
    </dialog>
  );
}

/* ───────────────────────── Final ───────────────────────── */

/** Cerrar el duelo (RF-107 y RF-112). */
function Finish({ state, names, me, mode, duel }: {
  state: ManagerState; names: [string, string]; me: Side; mode: "one" | "two"; duel: ManagerDuel | null;
}) {
  const router = useRouter();
  const [result, setResult] = useState<{ error?: string; ok?: string }>();
  const [busy, setBusy] = useState(false);
  const auto = mode === "two" && state.autosave[0] && state.autosave[1];
  const tried = useRef(false);
  const w = state.winner!;
  const mine = state.score[me];
  const theirs = state.score[other(me)];

  const done = () => {
    clearLocal(duel?.matchId ?? null);
    router.push(duel ? duel.back : "/duelos");
    router.refresh();
  };

  const discard = async () => {
    if (!duel) return;
    if (mode === "two") {
      const r = await abandonManager(duel.matchId, duel.back);
      if (r?.error) return setResult(r);
    }
    done();
  };

  const send = async () => {
    if (!duel) return;
    setBusy(true);
    // Primero el resumen (RF-109): mientras la partida no tiene resultado se puede reescribir.
    const summary = buildSummary(state);
    if (summary) await saveSummary(duel.matchId, summary).catch(() => undefined);
    const r = auto ? await finishManagerAuto(duel.matchId, duel.back)
      : mode === "one" ? await reportOneDevice(duel.matchId, duel.back, mine, theirs)
      : await reportFromManager(duel.matchId, duel.back, duel.kind === "tournament", mine, theirs);
    setBusy(false);
    setResult(r);
    if (!r?.error) setTimeout(done, 1200);
  };

  // Con guardado automático, cualquiera de los dos móviles lo guarda al llegar aquí.
  useEffect(() => {
    if (auto && !tried.current) { tried.current = true; void send(); }
  });

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 overflow-y-auto px-4 py-6">
      <p className="text-sm font-semibold text-brand">{duel?.kind === "tournament" ? "Fin de la partida" : "Fin del duelo"}</p>
      <h1 className="font-display text-3xl font-bold">Victoria de {names[w]}</h1>
      <p className="font-display text-5xl font-bold tabular-nums">{state.score[0]}-{state.score[1]}</p>
      <ol className="flex flex-col gap-1 text-sm text-mute">
        {state.games.map((g, i) => (
          <li key={i}>Partida {i + 1}: ganó {names[g.winner]} ({g.lp[0]} – {g.lp[1]} LP)</li>
        ))}
      </ol>

      {duel ? (
        <>
          <p className="text-sm text-mute">
            {auto ? "Los dos activasteis el guardado automático: se guarda ya confirmado y se aplica el Elo."
              : mode === "one" ? "Al enviarlo, tu rival lo confirma desde su móvil cuando lo tenga, o lo cierra un admin."
              : "Envía el resultado: tu rival lo confirma desde su móvil."}
          </p>
          {!auto && (
            <button type="button" className={buttonClass()} disabled={busy || !!result?.ok} onClick={send}>
              <Save aria-hidden className="size-4" /> Enviar resultado {mine}-{theirs}
            </button>
          )}
          {auto && result?.error && (
            <button type="button" className={buttonClass()} disabled={busy} onClick={send}>Reintentar el guardado</button>
          )}
          <Notice state={result} />
          {/* Si el resultado no es correcto, se sale sin guardar y se pone a mano. */}
          {!result?.ok && (
            <button type="button" className={buttonClass("secondary")} disabled={busy} onClick={discard}>
              Salir sin guardar
            </button>
          )}
        </>
      ) : (
        <button type="button" className={buttonClass()} onClick={done}>Terminar</button>
      )}
    </div>
  );
}
