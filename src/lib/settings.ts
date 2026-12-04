import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_FORMAT_TABLE, type FormatRow } from "./domain/format";

/** Configuración de la app (RF-44), una sola fila en app_settings. */
export interface AppSettings {
  elo_initial: number;
  k_base: number;
  k_provisional: number;
  provisional_games: number;
  ranking_min_matches: number;
  confirm_timeout_minutes: number;
  game_formats: string[];
  format_table: FormatRow[];
  /** Límites para organizadores (RF-70). */
  organizer_max_open: number;
  organizer_max_capacity: number;
  /** Duelos amistosos (RF-83): con Elo por pareja y semana, horas para responder y retos sin respuesta por jugador. */
  duel_weekly_cap: number;
  challenge_ttl_hours: number;
  max_pending_challenges: number;
  /** Anti-spam de publicaciones (RF-138): comentarios y reenvíos por hora y jugador. */
  comments_per_hour: number;
  shares_per_hour: number;
  /** Espacio de Storage del plan de Supabase, para comparar con lo usado (RF-139). */
  storage_limit_mb: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  elo_initial: 1500, k_base: 32, k_provisional: 40, provisional_games: 10, ranking_min_matches: 5,
  confirm_timeout_minutes: 15, game_formats: ["Avanzado (TCG)"], format_table: DEFAULT_FORMAT_TABLE,
  organizer_max_open: 3, organizer_max_capacity: 32,
  duel_weekly_cap: 3, challenge_ttl_hours: 48, max_pending_challenges: 5,
  comments_per_hour: 60, shares_per_hour: 30, storage_limit_mb: 1024,
};

export async function loadSettings(supabase: SupabaseClient): Promise<AppSettings> {
  const { data } = await supabase
    .from("app_settings")
    .select("elo_initial, k_base, k_provisional, provisional_games, ranking_min_matches, confirm_timeout_minutes, game_formats, format_table, duel_weekly_cap, challenge_ttl_hours, max_pending_challenges, organizer_max_open, organizer_max_capacity, comments_per_hour, shares_per_hour, storage_limit_mb")
    .maybeSingle<AppSettings>();
  return data ?? DEFAULT_SETTINGS;
}
