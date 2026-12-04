import { expect, test } from "@playwright/test";
import { db, deleteTestTournament, expectEloMatchesHistory, login, profileId, testName } from "./helpers";

let tournamentId: string;
let matchId: string;
let yugi: string;
let joey: string;

test.beforeAll(async () => {
  const s = db();
  [yugi, joey] = await Promise.all([profileId("Yugi"), profileId("Joey")]);
  const { data: t, error } = await s.from("tournaments").insert({
    name: testName("resultado"),
    starts_at: new Date().toISOString(),
    registration_deadline: new Date().toISOString(),
    game_format: "Avanzado (TCG)",
    best_of: 3,
    capacity: 8,
    status: "swiss",
    swiss_rounds: 1,
    top_cut: 0,
    current_round: 1,
  }).select("id").single();
  if (error) throw error;
  tournamentId = t.id;
  await s.from("registrations").insert([yugi, joey].map((player_id) => ({ tournament_id: tournamentId, player_id })));
  const { data: r } = await s.from("rounds").insert({ tournament_id: tournamentId, number: 1, phase: "swiss" }).select("id").single();
  const { data: m, error: me } = await s.from("matches").insert({
    tournament_id: tournamentId, round_id: r!.id, table_number: 1, player1_id: yugi, player2_id: joey,
  }).select("id").single();
  if (me) throw me;
  matchId = m.id;
});

test.afterAll(async () => {
  if (tournamentId) await deleteTestTournament(tournamentId);
  if (yugi) await expectEloMatchesHistory([yugi, joey]);
});

test("un jugador reporta, su rival confirma y el Elo cambia", async ({ browser }) => {
  const yugiPage = await (await browser.newContext()).newPage();
  await login(yugiPage, "yugi@local.test");
  await yugiPage.goto("/mi-partida");
  await yugiPage.getByRole("button", { name: "Reportar: ganaste 2-0" }).click();
  await expect.poll(async () => (await db().from("matches").select("status").eq("id", matchId).single()).data?.status).toBe("reported");

  const joeyPage = await (await browser.newContext()).newPage();
  await login(joeyPage, "joey@local.test");
  await joeyPage.goto("/mi-partida");
  await expect(joeyPage.getByText("Tu rival reportó: perdiste 0-2. ¿Es correcto?")).toBeVisible();
  await joeyPage.getByRole("button", { name: "Sí, confirmar" }).click();

  await expect.poll(async () => (await db().from("matches").select("status").eq("id", matchId).single()).data?.status).toBe("confirmed");
  const { data: hist } = await db().from("elo_history").select("player_id, delta").eq("match_id", matchId);
  expect(hist).toHaveLength(2);
  expect(hist!.find((h) => h.player_id === yugi)!.delta).toBeGreaterThan(0);
  expect(hist!.find((h) => h.player_id === joey)!.delta).toBeLessThan(0);
});
