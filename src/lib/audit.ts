import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateTime } from "./datetime";
import { ROLE_LABEL, type UserRole } from "./types";

/** Una entrada de audit_log: historial de un torneo o bitácora de administración (RF-69, RF-78). */
export interface AuditEntry {
  id: number;
  created_at: string;
  actor_id: string | null;
  scope: "platform" | "tournament";
  tournament_id: string | null;
  action: string;
  detail: Record<string, unknown>;
  tournament?: { name: string } | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Alias de todos los usuarios que aparecen en las entradas (autor y detalle). */
export async function loadAuditNames(supabase: SupabaseClient, entries: AuditEntry[]): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const e of entries) {
    if (e.actor_id) ids.add(e.actor_id);
    for (const k of ["player", "user", "from", "to"]) {
      const v = e.detail[k];
      if (typeof v === "string" && UUID.test(v)) ids.add(v);
    }
  }
  if (ids.size === 0) return new Map();
  const { data } = await supabase.from("profiles").select("id, alias").in("id", [...ids]);
  return new Map((data ?? []).map((p) => [p.id as string, p.alias as string]));
}

const FIELD: Record<string, string> = {
  name: "nombre", starts_at: "fecha", location: "lugar", game_format: "formato", best_of: "partidas",
  capacity: "cupo", registration_deadline: "cierre de inscripciones", description: "descripción",
  elo_initial: "Elo inicial", k_base: "factor K", k_provisional: "factor K provisional",
  provisional_games: "partidas provisionales", ranking_min_matches: "mínimo para el ranking",
  confirm_timeout_minutes: "aviso de resultados sin confirmar", game_formats: "formatos de juego",
  format_table: "tabla de rondas y top", organizer_max_open: "torneos abiertos por organizador",
  subscription_grace_days: "días de gracia de los planes",
  organizer_max_capacity: "cupo máximo de organizadores",
  duel_weekly_cap: "duelos con Elo por semana", challenge_ttl_hours: "horas para responder un reto",
  max_pending_challenges: "retos sin respuesta",
};

const score = (v: unknown) => (Array.isArray(v) ? v.join("-") : "—");

/** Frase en español de lo que pasó, sin el autor ni la fecha. */
export function describeAudit(e: AuditEntry, names: Map<string, string>): string {
  const d = e.detail;
  const who = (k: string) => (typeof d[k] === "string" ? names.get(d[k] as string) ?? "un usuario borrado" : "alguien");
  const changed = () => Object.keys(d).map((k) => FIELD[k] ?? k).join(", ");
  switch (e.action) {
    case "post.hidden": return "Ocultó una publicación denunciada";
    case "post.unhidden": return "Volvió a mostrar una publicación oculta";
    case "comment.removed": return "Borró un comentario denunciado";
    case "report.dismissed": return "Descartó una denuncia";
    case "tournament.created": return d.published ? "Creó y publicó el torneo" : "Creó el torneo como borrador";
    case "tournament.published": return "Publicó el torneo: reservas abiertas";
    case "tournament.updated": return `Editó el torneo (${changed()})`;
    case "tournament.cancelled": return "Canceló el torneo";
    case "tournament.transferred": return `Pasó la propiedad de ${who("from")} a ${who("to")}`;
    case "registration.added": return `Inscribió a ${who("player")}`;
    case "registration.removed": return `Quitó a ${who("player")} de los inscritos`;
    case "registration.closed": return `Cerró las inscripciones con ${d.players} jugadores (${d.rounds} rondas, top ${d.top})`;
    case "registration.reopened": return "Reabrió las inscripciones";
    case "structure.changed": return `Cambió la estructura a ${d.rounds} rondas y top ${d.top}`;
    case "round.created": return d.round === 1 ? "Inició el torneo: ronda 1 emparejada" : `Generó la ronda ${d.round}`;
    case "round.repaired": return `Volvió a emparejar la ronda ${d.round}`;
    case "swiss.closed": return d.top ? `Cerró el suizo y emparejó el top ${d.top}` : "Cerró el suizo y finalizó el torneo";
    case "match.decided":
      return d.from_status === "disputed"
        ? `Decidió una partida en disputa: ${score(d.result)} (reportado ${score(d.reported)})`
        : d.from_status === "reported" ? `Fijó una partida reportada: ${score(d.result)}` : `Puso el resultado de una partida: ${score(d.result)}`;
    case "match.validated": return `Validó un resultado reportado: ${score(d.result)}`;
    case "match.corrected": return `Corrigió un resultado de ${score(d.from)} a ${score(d.to)}${d.phase === "top" ? " (top)" : ` (ronda ${d.round})`}`;
    case "player.dropped": return d.disqualified ? `Descalificó a ${who("player")}` : `Retiró a ${who("player")}`;
    case "staff.added": return `Añadió a ${who("user")} como co-organizador`;
    case "staff.removed": return `Quitó a ${who("user")} de co-organizador`;
    case "user.role": return `Cambió el rol de ${who("user")}: ${ROLE_LABEL[d.from as UserRole] ?? d.from} → ${ROLE_LABEL[d.to as UserRole] ?? d.to}`;
    case "user.deactivated": return `Desactivó la cuenta de ${who("user")}`;
    case "user.reactivated": return `Reactivó la cuenta de ${who("user")}`;
    case "settings.updated": return `Cambió la configuración (${changed()})`;
    case "season.created": return `Creó la temporada «${d.name}»`;
    case "season.updated": return `Editó la temporada «${(d.to as { name?: string })?.name ?? ""}»`;
    case "season.deleted": return `Borró la temporada «${d.name}»`;
    case "elo.recalculated": return "Recalculó todo el Elo";
    case "subscription.granted":
      return `Activó el plan ${d.plan} a ${who("user")} hasta el ${typeof d.ends_at === "string" ? formatDateTime(d.ends_at) : "—"}${d.amount != null ? ` (${d.amount})` : ""}`;
    case "subscription.cancelled": return `Canceló el plan ${d.plan} de ${who("user")}`;
    case "plan.updated": return `Editó el plan ${d.plan}`;
    case "plan_request.approved": return `Aprobó la solicitud de ${who("user")}: plan ${d.plan}`;
    case "plan_request.rejected": return `Rechazó la solicitud de ${who("user")} del plan ${d.plan}`;
    default: return e.action;
  }
}

/** Valor anterior y nuevo de cada campo cambiado, para mostrarlos bajo la frase. */
export function auditChanges(e: AuditEntry): { field: string; from: string; to: string }[] {
  if (e.action !== "tournament.updated" && e.action !== "settings.updated") return [];
  const show = (v: unknown) => {
    if (v === null || v === undefined || v === "") return "—";
    if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? v.join(", ") : `${v.length} filas`;
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
    return String(v);
  };
  return Object.entries(e.detail).map(([k, v]) => {
    const [from, to] = Array.isArray(v) ? v : [undefined, v];
    return { field: FIELD[k] ?? k, from: show(from), to: show(to) };
  });
}
