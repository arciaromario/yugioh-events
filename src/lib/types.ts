export type UserRole = "player" | "organizer" | "admin";

/** Nombre de cada rol en la interfaz (RF-58). */
export const ROLE_LABEL: Record<UserRole, string> = { player: "Jugador", organizer: "Organizador", admin: "Admin" };

/** Puede crear torneos y ver los que organiza en Torneos (RF-64). */
export const canOrganize = (p: { role: UserRole; is_active: boolean } | null | undefined) =>
  Boolean(p?.is_active && p.role === "organizer");

/** Puede entrar en Administración (RF-71). */
export const isAdmin = (p: { role: UserRole; is_active: boolean } | null | undefined) =>
  Boolean(p?.is_active && p.role === "admin");
export type TournamentStatus =
  | "draft" | "published" | "registration_closed" | "swiss" | "top_cut" | "finished" | "cancelled";

export interface Profile {
  id: string;
  alias: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  favorite_deck: string | null;
  role: UserRole;
  is_active: boolean;
  elo: number;
  peak_elo: number;
  matches_played: number;
}

export interface Tournament {
  id: string;
  name: string;
  starts_at: string;
  location: string | null;
  game_format: string;
  best_of: 1 | 3;
  capacity: number;
  registration_deadline: string;
  description: string | null;
  status: TournamentStatus;
  swiss_rounds: number | null;
  top_cut: number | null;
  current_round: number;
  /** Quien lo gestiona sin conexión ahora mismo (RF-166), o null. */
  offline_by?: string | null;
  offline_since?: string | null;
}

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  draft: "Borrador",
  published: "Inscripciones abiertas",
  registration_closed: "Inscripciones cerradas",
  swiss: "Fase suiza",
  top_cut: "Top cut",
  finished: "Finalizado",
  cancelled: "Cancelado",
};

export interface PlayerStats {
  player_id: string;
  ranking_position: number | null;
  wins: number;
  draws: number;
  losses: number;
  tournaments_played: number;
  tops: number;
  titles: number;
}

export interface EloPoint {
  elo_before: number;
  elo_after: number;
  delta: number;
  created_at: string;
}

export interface RecentTournament {
  id: string;
  name: string;
  starts_at: string;
  final_position: number | null;
  players: number;
  top_cut: number | null;
}

export interface RecentMatch {
  id: string;
  played_at: string;
  rival: string | null;
  my_games: number;
  their_games: number;
  delta: number;
  elo_after: number;
  tournament_id: string | null; // null = duelo amistoso
  tournament: string;
  round: string;
}
