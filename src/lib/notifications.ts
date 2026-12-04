import { AlertTriangle, Ban, Bell, BookX, CheckCheck, ClipboardCheck, Medal, Megaphone, Sparkles, Swords, Ticket, UserPlus, X, type LucideIcon } from "lucide-react";

/**
 * Tipos de aviso (columna notifications.kind). El catálogo completo, con cuándo se
 * envía cada uno y cómo añadir otros, está en docs/notificaciones.html.
 */
type Tone = "brand" | "ok" | "danger" | "gold";

const KINDS: Record<string, { icon: LucideIcon; tone: Tone }> = {
  round_paired: { icon: Swords, tone: "brand" },
  result_reported: { icon: ClipboardCheck, tone: "gold" },
  result_resolved: { icon: CheckCheck, tone: "ok" },
  waitlist_promoted: { icon: Ticket, tone: "ok" },
  tournament_cancelled: { icon: Ban, tone: "danger" },
  // Duelos amistosos (docs/extension-jugador.html)
  challenge_received: { icon: Swords, tone: "brand" },
  challenge_accepted: { icon: Swords, tone: "ok" },
  open_challenge: { icon: Megaphone, tone: "brand" },
  challenge_declined: { icon: X, tone: "gold" },
  challenge_cancelled: { icon: Ban, tone: "danger" },
  challenge_expired: { icon: X, tone: "gold" },
  duel_reported: { icon: ClipboardCheck, tone: "gold" },
  duel_confirmed: { icon: CheckCheck, tone: "ok" },
  duel_disputed: { icon: AlertTriangle, tone: "danger" },
  duel_resolved: { icon: CheckCheck, tone: "ok" },
  duel_cancelled: { icon: Ban, tone: "danger" },
  app_released: { icon: Sparkles, tone: "brand" },
  // Recetas (docs/extension-jugador.html)
  recipe_illegal: { icon: BookX, tone: "danger" },
  // Perfil social (docs/insignias.html)
  achievement_earned: { icon: Medal, tone: "gold" },
  new_follower: { icon: UserPlus, tone: "brand" },
};

const TONE_CLASS: Record<Tone, string> = {
  brand: "bg-brand-solid/10 text-brand",
  ok: "bg-ok/10 text-ok",
  danger: "bg-danger/10 text-danger",
  gold: "bg-gold/15 text-gold",
};

export function notificationStyle(kind: string): { icon: LucideIcon; className: string } {
  const k = KINDS[kind] ?? { icon: Bell, tone: "brand" as Tone };
  return { icon: k.icon, className: TONE_CLASS[k.tone] };
}

/** Enlace del aviso: el suyo, o el del torneo en los antiguos. */
export function notificationHref(n: { url: string | null; tournament_id: string | null }): string | null {
  if (n.url?.startsWith("/")) return n.url;
  return n.tournament_id ? `/torneos/${n.tournament_id}` : null;
}
