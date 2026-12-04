import { expect, test } from "@playwright/test";
import { db, login, profileId } from "./helpers";

// Deja los datos como estaban: la solicitud, la suscripción y los avisos que crea la
// prueba. La bitácora no se puede borrar (es inmutable) y queda «Aprobó la solicitud…».
const START = new Date().toISOString();
test.afterAll(async () => {
  const s = db();
  const joey = await profileId("Joey");
  await s.from("plan_requests").delete().eq("user_id", joey).gte("created_at", START);
  await s.from("subscriptions").delete().eq("user_id", joey).gte("created_at", START);
  await s.from("notifications").delete().in("kind", ["subscription_activated", "plan_requested"]).gte("created_at", START);
});

test("sin plan no se publica; el jugador pide un plan desde su perfil y el Admin lo aprueba", async ({ browser }) => {
  // Joey (gratis) no puede publicar fotos.
  const joey = await (await browser.newContext()).newPage();
  await login(joey, "joey@local.test");
  await joey.goto("/publicaciones/nueva");
  await expect(joey.getByRole("heading", { name: "Publicar fotos es de los planes de pago" })).toBeVisible();

  // Pide Duelista Experto desde la pestaña Plan de su perfil.
  await joey.goto("/perfil");
  await joey.getByRole("navigation", { name: "Secciones de tu perfil" }).getByRole("link", { name: "Plan" }).click();
  await expect(joey).toHaveURL(/\/perfil\/plan$/);
  await joey.getByRole("button", { name: "Elegir Duelista Experto" }).click();
  const sheet = joey.getByRole("dialog", { name: "Pedir un plan" });
  await expect(sheet.getByRole("radio", { name: /Duelista Experto/ })).toBeChecked();
  await sheet.locator("label", { hasText: "3 meses" }).click();
  await expect(sheet.getByRole("radio", { name: "3 meses" })).toBeChecked();
  await sheet.getByLabel(/Mensaje para el administrador/).fill("Pago móvil E2E");
  await sheet.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(sheet).toBeHidden();
  await expect(joey.getByRole("heading", { name: "Solicitud pendiente" })).toBeVisible();
  await expect(joey.getByText(/por 3 meses/)).toBeVisible();

  // El Admin la ve en Suscripciones y la aprueba.
  const admin = await (await browser.newContext()).newPage();
  await login(admin, "admin@local.test");
  await admin.goto("/admin/suscripciones");
  const item = admin.getByRole("listitem").filter({ hasText: "Pago móvil E2E" });
  await item.getByRole("button", { name: "Aprobar" }).click();
  await item.getByRole("button", { name: "Activar a Joey" }).click();
  await expect(admin.getByText("Aprobada: plan activado y jugador avisado.")).toBeVisible();

  // Joey ya tiene el plan, el aviso y puede abrir el editor de publicaciones.
  await joey.goto("/perfil/plan");
  await expect(joey.getByText(/Hasta el .* quedan \d+ días/)).toBeVisible();
  await joey.goto("/avisos");
  await expect(joey.getByText("Ya tienes el plan Duelista Experto")).toBeVisible();
  await joey.goto("/publicaciones/nueva");
  await expect(joey.getByText(/Hasta 4 fotos/).first()).toBeVisible();
});
