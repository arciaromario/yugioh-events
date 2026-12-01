import type { EloPoint } from "@/lib/types";

/** Evolución del Elo partida a partida (RF-08). SVG sin librerías; se escala con el ancho. */
export function EloChart({ points }: { points: EloPoint[] }) {
  if (points.length < 2) {
    return <p className="text-sm text-mute">La gráfica aparece a partir de la segunda partida.</p>;
  }

  const values = [points[0].elo_before, ...points.map((p) => p.elo_after)];
  const W = 320, H = 120, PAD_X = 4, PAD_Y = 14;
  const min = Math.min(...values), max = Math.max(...values);
  const span = Math.max(max - min, 20);
  const lo = min - (span - (max - min)) / 2;
  const x = (i: number) => PAD_X + (i / (values.length - 1)) * (W - PAD_X * 2);
  const y = (v: number) => PAD_Y + (1 - (v - lo) / span) * (H - PAD_Y * 2);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(values.length - 1)},${H} L${x(0)},${H} Z`;
  const peak = values.indexOf(max);
  const last = values.length - 1;

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full overflow-visible" role="img"
        aria-label={`Elo de ${values[0]} a ${values[last]} en ${points.length} partidas`}>
        <path d={area} fill="var(--brand)" opacity="0.12" />
        <path d={line} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"
          vectorEffect="non-scaling-stroke" />
        <circle cx={x(peak)} cy={y(max)} r="4" fill="var(--gold)" />
        <circle cx={x(last)} cy={y(values[last])} r="4" fill="var(--brand)" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-mute">
        <span>Inicio {values[0]}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-gold" /> Máximo {max}</span>
        <span>Ahora {values[last]}</span>
      </figcaption>
    </figure>
  );
}
