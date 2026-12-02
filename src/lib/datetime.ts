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
