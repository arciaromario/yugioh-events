import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("una contraseña equivocada no entra y dice por qué", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("yugi@local.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("no-es-esta");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("un jugador entra y ve los torneos y la barra inferior", async ({ page }) => {
  await login(page, "yugi@local.test");
  await expect(page).toHaveURL(/\/torneos/);
  const nav = page.getByRole("navigation", { name: "Principal" });
  for (const tab of ["Torneos", "Ranking", "Jugar", "Cartas", "Decks"]) {
    await expect(nav.getByRole("link", { name: tab })).toBeVisible();
  }
});
