/**
 * The app's time zone for showing dates. The server formats dates; without this,
 * Vercel (UTC) would show tournament times several hours off.
 * Set NEXT_PUBLIC_TIME_ZONE (e.g. "America/Caracas") in .env.local and in Vercel.
 */
export const APP_TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es", { timeZone: APP_TIME_ZONE, ...o });

/** "8 dic 2026, 16:42" */
export const formatDateTime = (iso: string) => fmt({ dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
/** "8 dic 2026" */
export const formatDate = (iso: string) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
