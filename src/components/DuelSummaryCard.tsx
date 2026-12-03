"use client";

import { Activity, Clock, TrendingUp, Zap } from "lucide-react";
import { useId, useState } from "react";
import { formatDuration, keyMoments, type DuelSummary, type SummaryGame } from "@/lib/domain/duelSummary";

const SERIES = ["var(--chart-1)", "var(--chart-2)"] as const;

/**
 * Resumen de un duelo jugado con el gestor (RF-109): duración, momentos clave y la
 * gráfica de LP de cada partida. `names` va en el orden de la partida: [player1, player2].
 */
export function DuelSummaryCard({ summary, names, title = "Resumen del duelo" }: {
  summary: DuelSummary; names: [string, string]; title?: string;
}) {
  const id = useId();
  const k = keyMoments(summary);
  const turns = summary.games.reduce((n, g) => n + g.turns, 0);

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4">
      <h2 id={`${id}-t`} className="flex items-center gap-2 font-display text-lg font-bold">
        <Activity aria-hidden className="size-5 text-brand" /> {title}
      </h2>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Stat icon={Clock} label="Duración" value={formatDuration(summary.ms)}
          note={`${summary.games.length} ${summary.games.length === 1 ? "partida" : "partidas"} · ${turns} turnos`} />
        {k.biggestHit && (
          <Stat icon={Zap} label="Mayor golpe" value={`${k.biggestHit.amount.toLocaleString("es")} LP`}
            note={`a ${names[k.biggestHit.side]}${summary.games.length > 1 ? `, partida ${k.biggestHit.game + 1}` : ""}`} />
        )}
        {k.comebacks.map((c) => (
          <Stat key={c.game} icon={TrendingUp} label="Remontada" value={`${names[c.side]} ganó`}
            note={`${summary.games.length > 1 ? `Partida ${c.game + 1}: ` : ""}llegó a ir ${c.deficit.toLocaleString("es")} LP por detrás`} />
        ))}
      </dl>

      {/* Leyenda: el color nunca es la única pista (cada línea lleva su nombre al final). */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Leyenda">
        {names.map((n, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-0.5 w-4 rounded-full" style={{ background: SERIES[i], height: 2 }} /> {n}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-4">
        {summary.games.map((g, i) => (
          <GameChart key={i} game={g} index={i} total={summary.games.length} startLp={summary.startLp} names={names} />
        ))}
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value, note }: { icon: typeof Clock; label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="flex items-center gap-1.5 text-mute"><Icon aria-hidden className="size-4" /> {label}</dt>
      <dd className="font-display text-lg font-bold tabular-nums leading-tight">{value}</dd>
      <dd className="text-xs text-mute">{note}</dd>
    </div>
  );
}

const W = 320;
const H = 120;
const PAD = { l: 4, r: 52, t: 8, b: 18 };

/** Minutos «m:ss» desde el inicio de la partida. */
const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function GameChart({ game, index, total, startLp, names }: {
  game: SummaryGame; index: number; total: number; startLp: number; names: [string, string];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = game.points;
  const end = Math.max(game.ms, pts[pts.length - 1][0], 1);
  const top = Math.max(startLp, ...pts.flatMap((p) => [p[1], p[2]]));
  const x = (t: number) => PAD.l + (t / end) * (W - PAD.l - PAD.r);
  const y = (lp: number) => PAD.t + (1 - lp / top) * (H - PAD.t - PAD.b);
  // Los LP cambian a saltos: línea en escalón que se alarga hasta el final de la partida.
  const path = (s: 1 | 2) => {
    let d = `M${x(0)},${y(pts[0][s])}`;
    for (let i = 1; i < pts.length; i++) d += `H${x(pts[i][0])}V${y(pts[i][s])}`;
    return `${d}H${x(end)}`;
  };
  const last = pts[pts.length - 1];
  const label = `Partida ${index + 1}${total > 1 ? ` de ${total}` : ""}: ganó ${names[game.winner]}, ${game.turns} turnos, ${formatDuration(game.ms)}. Terminó ${names[0]} ${last[1]} LP, ${names[1]} ${last[2]} LP.`;

  // El punto más cercano al dedo o al ratón (el objetivo es toda la gráfica, no la línea).
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = (((e.clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r) * end;
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i;
    setHover(best);
  };
  const h = hover !== null ? pts[hover] : null;
  // Etiquetas finales separadas si las dos líneas acaban casi en el mismo sitio.
  const ends = [y(last[1]), y(last[2])];
  if (Math.abs(ends[0] - ends[1]) < 12) {
    const mid = (ends[0] + ends[1]) / 2;
    const up = last[1] >= last[2] ? 0 : 1;
    ends[up] = mid - 6;
    ends[1 - up] = mid + 6;
  }

  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="flex justify-between text-xs text-mute">
        <span className="font-semibold text-ink">Partida {index + 1} · ganó {names[game.winner]}</span>
        <span>{game.turns} turnos · {formatDuration(game.ms)}</span>
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label={label}
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
          {/* Rejilla discreta: 0 y los LP iniciales. */}
          {[0, startLp].map((v) => (
            <line key={v} x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
          ))}
          <text x={PAD.l} y={H - 4} fontSize={10} fill="var(--mute)">0:00</text>
          <text x={W - PAD.r} y={H - 4} fontSize={10} fill="var(--mute)" textAnchor="end">{clock(end)}</text>
          {([1, 2] as const).map((s) => (
            <path key={s} d={path(s)} fill="none" stroke={SERIES[s - 1]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {([1, 2] as const).map((s) => (
            <text key={s} x={W - PAD.r + 6} y={ends[s - 1] + 3.5} fontSize={10} fill="var(--ink)" className="tabular-nums">
              {last[s]}
            </text>
          ))}
          {h && (
            <g>
              <line x1={x(h[0])} x2={x(h[0])} y1={PAD.t} y2={H - PAD.b} stroke="var(--mute)" strokeWidth={1} strokeDasharray="2 2" />
              {([1, 2] as const).map((s) => (
                <circle key={s} cx={x(h[0])} cy={y(h[s])} r={4} fill={SERIES[s - 1]} stroke="var(--card)" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
        {h && (
          <div aria-hidden className="pointer-events-none absolute top-0 rounded-md border border-line bg-bg px-2 py-1 text-xs shadow-sm tabular-nums"
            style={{ left: `${Math.min(70, (x(h[0]) / W) * 100)}%` }}>
            <span className="block text-mute">{clock(h[0])}</span>
            <span className="block">{names[0]}: {h[1]}</span>
            <span className="block">{names[1]}: {h[2]}</span>
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand">Ver como tabla</summary>
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">LP de la partida {index + 1}</caption>
          <thead className="text-xs text-mute">
            <tr><th scope="col" className="py-1 font-normal">Tiempo</th><th scope="col" className="font-normal">{names[0]}</th><th scope="col" className="font-normal">{names[1]}</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pts.map((p, i) => (
              <tr key={i}><td className="py-1">{clock(p[0])}</td><td>{p[1]}</td><td>{p[2]}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
