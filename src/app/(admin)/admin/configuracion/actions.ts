"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { TOP_SIZES, validateFormatTable, type FormatRow } from "@/lib/domain/format";
import { getSessionProfile } from "@/lib/supabase/server";

const int = (f: FormData, k: string) => Number.parseInt(String(f.get(k) ?? ""), 10);

/** Guarda la configuración de la app (RF-44, RF-75). Opcionalmente recalcula todo el Elo. */
export async function updateSettings(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };

  const formats = [...new Set(form.getAll("format").map((v) => String(v).trim()).filter(Boolean))];
  if (formats.length === 0) return { error: "Deja al menos un formato de juego." };
  if (formats.some((f) => f.length > 40)) return { error: "Cada formato puede tener como mucho 40 caracteres." };

  const elo = {
    elo_initial: int(form, "elo_initial"),
    k_base: int(form, "k_base"),
    k_provisional: int(form, "k_provisional"),
    provisional_games: int(form, "provisional_games"),
    ranking_min_matches: int(form, "ranking_min_matches"),
    confirm_timeout_minutes: int(form, "confirm_timeout_minutes"),
    organizer_max_open: int(form, "organizer_max_open"),
    organizer_max_capacity: int(form, "organizer_max_capacity"),
  };
  if (!(elo.elo_initial >= 100 && elo.elo_initial <= 3000)) return { error: "El Elo inicial va de 100 a 3000." };
  if (!(elo.k_base >= 1 && elo.k_base <= 100) || !(elo.k_provisional >= 1 && elo.k_provisional <= 100)) return { error: "Los factores K van de 1 a 100." };
  if (!(elo.provisional_games >= 0 && elo.provisional_games <= 50)) return { error: "Las partidas provisionales van de 0 a 50." };
  if (!(elo.ranking_min_matches >= 0 && elo.ranking_min_matches <= 50)) return { error: "El mínimo para el ranking va de 0 a 50 partidas." };
  if (!(elo.confirm_timeout_minutes >= 1 && elo.confirm_timeout_minutes <= 1440)) return { error: "El aviso de resultados sin confirmar va de 1 a 1440 minutos." };
  if (!(elo.organizer_max_open >= 1 && elo.organizer_max_open <= 50)) return { error: "Los torneos sin terminar por organizador van de 1 a 50." };
  if (!(elo.organizer_max_capacity >= 4 && elo.organizer_max_capacity <= 64)) return { error: "El cupo máximo de los organizadores va de 4 a 64." };

  const duels = {
    duel_weekly_cap: int(form, "duel_weekly_cap"),
    challenge_ttl_hours: int(form, "challenge_ttl_hours"),
    max_pending_challenges: int(form, "max_pending_challenges"),
  };
  if (!(duels.duel_weekly_cap >= 0 && duels.duel_weekly_cap <= 50)) return { error: "Los duelos con Elo por semana van de 0 a 50." };
  if (!(duels.challenge_ttl_hours >= 1 && duels.challenge_ttl_hours <= 336)) return { error: "Las horas para responder un reto van de 1 a 336 (dos semanas)." };
  if (!(duels.max_pending_challenges >= 1 && duels.max_pending_challenges <= 50)) return { error: "Los retos sin respuesta van de 1 a 50." };

  const posts = {
    comments_per_hour: int(form, "comments_per_hour"),
    shares_per_hour: int(form, "shares_per_hour"),
    storage_limit_mb: int(form, "storage_limit_mb"),
  };
  if (!(posts.comments_per_hour >= 1 && posts.comments_per_hour <= 1000)) return { error: "Los comentarios por hora van de 1 a 1000." };
  if (!(posts.shares_per_hour >= 1 && posts.shares_per_hour <= 500)) return { error: "Los reenvíos por hora van de 1 a 500." };
  if (!(posts.storage_limit_mb >= 100 && posts.storage_limit_mb <= 1048576)) return { error: "El espacio del plan va de 100 MB a 1 TB." };

  const maxes = form.getAll("row_max"), rounds = form.getAll("row_rounds"), tops = form.getAll("row_top");
  const table: FormatRow[] = maxes.map((m, i) => ({
    max: Number(m), rounds: Number(rounds[i]), top: Number(tops[i]) as (typeof TOP_SIZES)[number],
  }));
  const tableError = validateFormatTable(table);
  if (tableError) return { error: tableError };

  // La RPC comprueba que es admin y deja en la bitácora qué cambió (RF-78).
  const { error } = await supabase.rpc("admin_update_settings", { p_settings: { ...elo, ...duels, ...posts, game_formats: formats, format_table: table } });
  if (error) return { error: error.message || "No se pudo guardar la configuración." };

  let extra = "";
  if (form.get("recalc") === "on") {
    const { error: e2 } = await supabase.rpc("admin_recalc_elo");
    if (e2) return { error: "La configuración se guardó, pero no se pudo recalcular el Elo." };
    extra = " Elo de todos recalculado con los valores nuevos.";
  }
  revalidatePath("/", "layout");
  return { ok: `Configuración guardada.${extra}` };
}
