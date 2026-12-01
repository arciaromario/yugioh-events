export type UserRole = "player" | "admin";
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
