/**
 * Zona horaria de la app para mostrar fechas. Las fechas las formatea el servidor; sin
 * esto, Vercel (UTC) mostraría las horas de los torneos desplazadas varias horas.
 * Define NEXT_PUBLIC_TIME_ZONE (p. ej. "America/Caracas") en .env.local y en Vercel.
 */
export const APP_TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", { timeZone: APP_TIME_ZONE, ...o });

/** "8 dic 2026, 16:42" */
export const formatDateTime = (iso: string) => fmt({ dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
/** "8 dic 2026" */
export const formatDate = (iso: string) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/** Reloj de pared de `timeZone` en el instante `t`, como si fuera UTC (ms). */
function wallClock(t: number, timeZone: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

/**
 * Final del día de hoy (medianoche siguiente) en la zona de la app, en ISO. Si queda
 * menos de una hora, una hora desde ahora. Lo usa el reto abierto (RF-85).
 * El desfase de la zona se resuelve en la propia medianoche, así un cambio de hora
 * (horario de verano) entre ahora y medianoche no la desplaza.
 */
export function endOfTodayIso(now = new Date(), timeZone = APP_TIME_ZONE): string {
  const t = now.getTime() - (now.getTime() % 1000);
  const today = new Date(wallClock(t, timeZone));
  const midnightWall = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
  let end = midnightWall - (wallClock(t, timeZone) - t);
  for (let i = 0; i < 2; i++) end = midnightWall - (wallClock(end, timeZone) - end);
  return new Date(Math.max(end, now.getTime() + 3_600_000)).toISOString();
}

/** «ahora», «hace 5 min», «hace 3 h», «hace 2 d»; a partir de una semana, la fecha. */
export function formatRelative(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `hace ${Math.floor(s / 86400)} d`;
  return formatDate(iso);
}
