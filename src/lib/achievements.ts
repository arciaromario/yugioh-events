import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Award, BookOpen, Calculator, Copy, Crown, Flame, Heart, Medal, Mountain, Shield, Swords, Ticket, TrendingUp, Trophy,
  Undo2, UserPlus, Users, Zap, type LucideIcon,
} from "lucide-react";

/**
 * Insignias (RF-96). El catálogo vive en la tabla achievements y en docs/insignias.html;
 * aquí solo el icono de cada nombre de lucide que guarda la base de datos.
 */
export const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = {
  Award, BookOpen, Calculator, Copy, Crown, Flame, Heart, Medal, Mountain, Shield, Swords, Ticket, TrendingUp, Trophy,
  Undo2, UserPlus, Users, Zap,
};

export type Tier = "bronce" | "plata" | "oro";

export interface Achievement {
  key: string;
  name: string;
  /** En pasado, para la ganada («Ganó 10 partidas»). */
  description: string;
  /** Qué hacer, para la que falta («Gana 10 partidas»). */
  goal: string;
  icon: string;
  tier: Tier;
  grp: string;
  sort: number;
  /** Fecha en que la ganó el jugador; null si aún no. */
  earned_at: string | null;
}

/** Todo el catálogo, con las que ha ganado el jugador marcadas. */
export async function loadAchievements(supabase: SupabaseClient, playerId: string): Promise<Achievement[]> {
  const [{ data: all }, { data: mine }] = await Promise.all([
    supabase.from("achievements").select("key, name, description, goal, icon, tier, grp, sort").order("sort"),
    supabase.from("player_achievements").select("key, earned_at").eq("player_id", playerId),
  ]);
  const earned = new Map((mine ?? []).map((m) => [m.key as string, m.earned_at as string]));
  return ((all ?? []) as Omit<Achievement, "earned_at">[]).map((a) => ({ ...a, earned_at: earned.get(a.key) ?? null }));
}
