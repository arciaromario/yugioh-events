import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "duelo1234";

/** Cliente con la clave de servicio de Supabase local (global-setup comprueba que es local). */
export function db(): SupabaseClient {
  return createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SERVICE_KEY!, { auth: { persistSession: false } });
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Contraseña", { exact: true }).press("Enter");
  await expect(page).not.toHaveURL(/\/login/);
}

export async function profileId(alias: string): Promise<string> {
  const { data, error } = await db().from("profiles").select("id").eq("alias", alias).single();
  if (error) throw error;
  return data.id;
}

/** Nombre único para reconocer (y borrar) lo que crea cada prueba. */
export const testName = (what: string) => `E2E ${what} ${Date.now()}`;

/**
 * Borra un torneo de prueba deshaciendo solo lo que cambió la prueba: resta a cada
 * jugador el Elo de esas partidas y las descuenta de matches_played, y recalcula su
 * Elo máximo con el historial que queda (nunca restaura una copia anterior).
 */
export async function deleteTestTournament(tournamentId: string) {
  const s = db();
  const { data: matches } = await s.from("matches").select("id").eq("tournament_id", tournamentId);
  const ids = (matches ?? []).map((m) => m.id);
  const { data: hist } = ids.length
    ? await s.from("elo_history").select("player_id, delta").in("match_id", ids)
    : { data: [] as { player_id: string; delta: number }[] };
  await undoElo(hist ?? []);
  await s.from("tournaments").delete().eq("id", tournamentId);
  await recomputePeaks((hist ?? []).map((h) => h.player_id));
}

async function undoElo(hist: { player_id: string; delta: number }[]) {
  const s = db();
  for (const h of hist) {
    const { data: p } = await s.from("profiles").select("elo, matches_played").eq("id", h.player_id).single();
    if (!p) continue;
    await s.from("profiles").update({ elo: p.elo - h.delta, matches_played: Math.max(0, p.matches_played - 1) }).eq("id", h.player_id);
  }
}

async function recomputePeaks(playerIds: string[]) {
  const s = db();
  const { data: settings } = await s.from("app_settings").select("elo_initial").single();
  for (const id of new Set(playerIds)) {
    const { data: p } = await s.from("profiles").select("elo").eq("id", id).single();
    const { data: top } = await s.from("elo_history").select("elo_after").eq("player_id", id).order("elo_after", { ascending: false }).limit(1);
    const peak = Math.max(settings?.elo_initial ?? 1500, p?.elo ?? 0, top?.[0]?.elo_after ?? 0);
    await s.from("profiles").update({ peak_elo: peak }).eq("id", id);
  }
}

/** El Elo de cada perfil debe coincidir con el último elo_after de su historial. */
export async function expectEloMatchesHistory(playerIds: string[]) {
  const s = db();
  for (const id of playerIds) {
    const { data: p } = await s.from("profiles").select("elo").eq("id", id).single();
    const { data: last } = await s.from("elo_history").select("elo_after").eq("player_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1);
    if (last?.length) expect(p?.elo).toBe(last[0].elo_after);
  }
}
