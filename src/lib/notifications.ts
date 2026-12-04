import { AlertTriangle, AtSign, BadgeCheck, CircleX, Inbox, Ban, Bell, BookX, CalendarClock, CalendarX, CheckCheck, ClipboardCheck, ClipboardList, Heart, Medal, Megaphone, MessageCircle, MessageSquare, Reply, Send, Sparkles, Swords, Ticket, UserPlus, X, type LucideIcon } from "lucide-react";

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
  tournament_reminder: { icon: CalendarClock, tone: "brand" },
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
  recipe_commented: { icon: MessageSquare, tone: "brand" },
  // Perfil social (docs/insignias.html)
  achievement_earned: { icon: Medal, tone: "gold" },
  new_follower: { icon: UserPlus, tone: "brand" },
  // Publicaciones (docs/extension-red-social.html)
  post_liked: { icon: Heart, tone: "danger" },
  post_commented: { icon: MessageCircle, tone: "brand" },
  comment_replied: { icon: Reply, tone: "brand" },
  post_shared: { icon: Send, tone: "brand" },
  mentioned: { icon: AtSign, tone: "brand" },
  // Suscripciones (docs/extension-suscripciones.html). Sin categoría: no se silencian.
  subscription_activated: { icon: BadgeCheck, tone: "ok" },
  subscription_expiring: { icon: CalendarClock, tone: "gold" },
  subscription_expired: { icon: CalendarX, tone: "danger" },
  plan_requested: { icon: Inbox, tone: "brand" },
  plan_request_rejected: { icon: CircleX, tone: "danger" },
  admin_plans_digest: { icon: ClipboardList, tone: "gold" },
};

/**
 * Categorías que cada jugador puede silenciar en el móvil (Perfil → Opciones). Deben
 * coincidir con notification_category() en Postgres (migraciones 20261230000000, 20261231000001, 20270102000000 y 20270109000000).
 */
export const PUSH_CATEGORIES = [
  { key: "partidas", label: "Mis partidas", hint: "Emparejamientos y resultados que reporta tu rival." },
  { key: "torneos", label: "Mis torneos", hint: "Recordatorio antes de empezar, plaza libre y cancelaciones." },
  { key: "duelos", label: "Duelos", hint: "Retos, respuestas y resultados de duelos amistosos." },
  { key: "recetas", label: "Recetas", hint: "Comentarios en tus recetas y si la banlist deja ilegal una de ellas." },
  { key: "social", label: "Social", hint: "Insignias, nuevos seguidores, menciones y me gusta, comentarios y reenvíos de tus publicaciones." },
  { key: "novedades", label: "Novedades de la app", hint: "Cuando sale una versión nueva." },
] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number]["key"];

/**
 * Avisos que el Admin puede reservar a un plan (RF-155), por categoría. Deben coincidir
 * con private.payable_notification_kinds() en Postgres (migración 20270110000000). Los de
 * suscripciones y los del Admin no están: tienen que llegar siempre.
 */
export const PAYABLE_NOTIFICATIONS: { category: PushCategory; items: { kind: string; label: string }[] }[] = [
  { category: "torneos", items: [
    { kind: "tournament_reminder", label: "Recordatorio antes del torneo" },
    { kind: "waitlist_promoted", label: "Sales de la lista de espera" },
    { kind: "tournament_cancelled", label: "Torneo cancelado" },
  ] },
  { category: "partidas", items: [
    { kind: "round_paired", label: "Nueva ronda emparejada" },
    { kind: "result_reported", label: "Tu rival reportó el resultado" },
    { kind: "result_resolved", label: "Disputa resuelta o resultado corregido" },
  ] },
  { category: "duelos", items: [
    { kind: "challenge_received", label: "Te retan a un duelo" },
    { kind: "open_challenge", label: "Alguien busca duelo" },
    { kind: "challenge_accepted", label: "Aceptaron tu reto" },
    { kind: "challenge_declined", label: "Rechazaron tu reto" },
    { kind: "challenge_cancelled", label: "Retiraron el reto" },
    { kind: "challenge_expired", label: "Reto caducado" },
    { kind: "duel_reported", label: "Confirma el resultado del duelo" },
    { kind: "duel_confirmed", label: "Duelo confirmado" },
    { kind: "duel_disputed", label: "Tu rival disputó el duelo" },
    { kind: "duel_resolved", label: "Un admin cerró el duelo" },
    { kind: "duel_cancelled", label: "Duelo anulado" },
  ] },
  { category: "recetas", items: [
    { kind: "recipe_commented", label: "Comentan tu receta" },
    { kind: "recipe_illegal", label: "Tu receta ya no es legal" },
  ] },
  { category: "social", items: [
    { kind: "achievement_earned", label: "Nueva insignia" },
    { kind: "new_follower", label: "Nuevo seguidor" },
    { kind: "post_liked", label: "Me gusta en tu publicación" },
    { kind: "post_commented", label: "Comentario en tu publicación" },
    { kind: "comment_replied", label: "Respuesta a tu comentario" },
    { kind: "post_shared", label: "Te envían una publicación" },
    { kind: "mentioned", label: "Te mencionan" },
  ] },
  { category: "novedades", items: [
    { kind: "app_released", label: "Nueva versión de la app" },
  ] },
];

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
