import { expect, test } from "@playwright/test";
import { db, login, profileId } from "./helpers";

// Deja los datos como estaban: la suscripción y el aviso que crea la prueba. La bitácora
// no se puede borrar (es inmutable) y queda la entrada «Activó el plan…».
const NOTE = `E2E plan ${Date.now()}`;
const START = new Date().toISOString();
test.afterAll(async () => {
  const s = db();
  const joey = await profileId("Joey");
  await s.from("subscriptions").delete().eq("user_id", joey).eq("note", NOTE);
  await s.from("notifications").delete().eq("user_id", joey).eq("kind", "subscription_activated").gte("created_at", START);
});

test("sin plan no se publica; el Admin activa un plan y el jugador lo ve con su verificación", async ({ browser }) => {
  const joeyId = await profileId("Joey");

  // Joey (gratis) no puede publicar fotos.
  const joey = await (await browser.newContext()).newPage();
  await login(joey, "joey@local.test");
  await joey.goto("/publicaciones/nueva");
  await expect(joey.getByRole("heading", { name: "Publicar fotos es de los planes de pago" })).toBeVisible();
  await joey.goto("/perfil/plan");
  await expect(joey.getByText("Duelista", { exact: true }).first()).toBeVisible();

  // El Admin le activa Duelista Experto por un mes desde su ficha.
  const admin = await (await browser.newContext()).newPage();
  await login(admin, "admin@local.test");
  await admin.goto(`/admin/usuarios/${joeyId}`);
  await admin.getByRole("radio", { name: /Duelista Experto/ }).check();
  await admin.getByLabel(/Nota/).fill(NOTE);
  await admin.getByRole("button", { name: "Activar plan" }).click();
  await expect(admin.getByText("Plan activado. Le hemos avisado.")).toBeVisible();
  await expect(admin.getByRole("heading", { level: 1 }).getByText("Plan Duelista Experto")).toBeAttached();

  // Joey lo ve en Mi plan, tiene el aviso y ya puede abrir el editor de publicaciones.
  await joey.goto("/perfil/plan");
  await expect(joey.getByText(/Hasta el .* quedan \d+ días/)).toBeVisible();
  await joey.goto("/avisos");
  await expect(joey.getByText("Ya tienes el plan Duelista Experto")).toBeVisible();
  await joey.goto("/publicaciones/nueva");
  await expect(joey.getByText(/Hasta 4 fotos/).first()).toBeVisible();
});
