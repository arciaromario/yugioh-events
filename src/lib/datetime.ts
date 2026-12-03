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

/**
 * Final del día de hoy (medianoche siguiente) en la zona de la app, en ISO. Si queda
 * menos de una hora, una hora desde ahora. Lo usa el reto abierto (RF-85).
 */
export function endOfTodayIso(now = new Date(), timeZone = APP_TIME_ZONE): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map((p) => [p.type, p.value]));
  // Lo que falta para medianoche en esa zona, contado sobre su reloj de pared.
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const midnight = Date.UTC(+parts.year, +parts.month - 1, +parts.day + 1);
  const end = now.getTime() - (now.getTime() % 1000) + (midnight - wall);
  return new Date(Math.max(end, now.getTime() + 3_600_000)).toISOString();
}
