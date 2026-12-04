import { expect, test } from "@playwright/test";
import { db, login, profileId } from "./helpers";

let challengeId: string | undefined;

test.afterAll(async () => {
  if (!challengeId) return;
  const s = db();
  await s.from("notifications").delete().like("url", `/duelos/${challengeId}%`);
  await s.from("matches").delete().eq("challenge_id", challengeId);
  await s.from("challenges").delete().eq("id", challengeId);
});

test("retar a un jugador, que acepte y anular el duelo sin resultado", async ({ browser }) => {
  const joeyId = await profileId("Joey");
  const yugiPage = await (await browser.newContext()).newPage();
  await login(yugiPage, "yugi@local.test");
  await yugiPage.goto("/duelos/nuevo");
  await yugiPage.locator('select[name="rival"]').selectOption(joeyId);
  await yugiPage.getByRole("button", { name: "Enviar reto" }).click();
  await expect(yugiPage).toHaveURL(/\/duelos\/[0-9a-f-]{36}$/);
  challengeId = yugiPage.url().split("/").pop();

  const joeyPage = await (await browser.newContext()).newPage();
  await login(joeyPage, "joey@local.test");
  await joeyPage.goto(`/duelos/${challengeId}`);
  await joeyPage.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect.poll(async () => (await db().from("challenges").select("status").eq("id", challengeId!).single()).data?.status).toBe("accepted");

  await yugiPage.reload();
  await yugiPage.getByRole("button", { name: "Anular el duelo" }).click();
  await yugiPage.getByRole("button", { name: "Sí, anular" }).click();
  await expect.poll(async () => (await db().from("challenges").select("status").eq("id", challengeId!).single()).data?.status).not.toBe("accepted");
});
