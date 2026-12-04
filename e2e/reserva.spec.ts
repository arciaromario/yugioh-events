import { expect, test } from "@playwright/test";
import { db, deleteTestTournament, login, testName } from "./helpers";

let tournamentId: string;

test.beforeAll(async () => {
  const { data, error } = await db().from("tournaments").insert({
    name: testName("reserva"),
    starts_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    registration_deadline: new Date(Date.now() + 6 * 864e5).toISOString(),
    game_format: "Avanzado (TCG)",
    capacity: 8,
    status: "published",
  }).select("id").single();
  if (error) throw error;
  tournamentId = data.id;
});

test.afterAll(async () => {
  if (tournamentId) await deleteTestTournament(tournamentId);
});

test("reservar y liberar el puesto en un torneo publicado", async ({ page }) => {
  await login(page, "yugi@local.test");
  await page.goto(`/torneos/${tournamentId}`);

  await page.getByLabel(/Deck que vas a usar/).fill("Mago Oscuro");
  await page.getByRole("button", { name: "Reservar mi puesto · quedan 8" }).click();
  await expect(page.getByText("Tienes tu puesto reservado")).toBeVisible();

  const { data: reg } = await db().from("registrations").select("status, deck_name").eq("tournament_id", tournamentId).single();
  expect(reg).toEqual({ status: "confirmed", deck_name: "Mago Oscuro" });

  await page.getByRole("button", { name: "Liberar mi puesto" }).click();
  await expect(page.getByRole("button", { name: "Reservar mi puesto · quedan 8" })).toBeVisible();
});
