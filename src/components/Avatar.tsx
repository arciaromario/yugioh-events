const COLORS = ["#1d3fbf", "#b3261e", "#7a1fa2", "#11743f", "#8a6800", "#3a2e8c", "#0b6b7a", "#a3360f"];

/** Color estable por jugador, derivado del alias. Todos pasan 4,5:1 con texto blanco. */
export function colorFor(alias: string) {
  let h = 0;
  for (const c of alias) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function Avatar({ alias, url, size = 40 }: { alias: string; url?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (url) {
    return (
      // Imagen de Supabase Storage; next/image necesitaría configurar el dominio de cada entorno.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" style={style} className="shrink-0 rounded-full bg-card object-cover" />
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...style, background: colorFor(alias) }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white"
    >
      {alias.slice(0, 1).toUpperCase()}
    </span>
  );
}
