import path from "node:path";
import { expect, test } from "@playwright/test";
import { db, login, profileId } from "./helpers";

const CAPTION = `E2E foto ${Date.now()}`;
let postId: string | undefined;
let authorId: string | undefined;

// Deja los datos como estaban: la publicación (con sus me gusta, comentarios y avisos),
// sus fotos del bucket y el seguimiento que creó la prueba.
let createdFollow = false;
let subscriptionId: string | undefined;
test.afterAll(async () => {
  const s = db();
  if (subscriptionId) await s.from("subscriptions").delete().eq("id", subscriptionId);
  if (postId && authorId) {
    await s.from("notifications").delete().like("url", `/publicaciones/${postId}%`);
    await s.from("posts").delete().eq("id", postId);
    const { data } = await s.storage.from("posts").list(`${authorId}/${postId}`);
    if (data?.length) await s.storage.from("posts").remove(data.map((f) => `${authorId}/${postId}/${f.name}`));
  }
  if (createdFollow) {
    await s.from("follows").delete().eq("follower_id", await profileId("Joey")).eq("followee_id", await profileId("Yugi"));
  }
});

test("publicar fotos, que un seguidor la vea, le dé me gusta y comente, y el autor reciba los avisos", async ({ browser }) => {
  authorId = await profileId("Yugi");
  const joeyId = await profileId("Joey");
  const s = db();
  const { data: f } = await s.from("follows").select("follower_id").eq("follower_id", joeyId).eq("followee_id", authorId).maybeSingle();
  if (!f) {
    await s.from("follows").insert({ follower_id: joeyId, followee_id: authorId });
    createdFollow = true;
  }
  // Publicar es de los planes de pago (RF-153): Yugi tiene Duelista Experto mientras dura la prueba.
  const { data: sub, error } = await s.from("subscriptions").insert({
    user_id: authorId, plan_key: "experto", starts_at: new Date(Date.now() - 60_000).toISOString(),
    ends_at: new Date(Date.now() + 3_600_000).toISOString(), note: "E2E publicaciones",
  }).select("id").single();
  expect(error).toBeNull();
  subscriptionId = sub!.id;

  // Yugi publica dos fotos en vertical.
  const yugi = await (await browser.newContext()).newPage();
  await login(yugi, "yugi@local.test");
  await yugi.goto("/publicaciones/nueva");
  const foto = path.join(__dirname, "fixtures", "foto.jpg");
  await yugi.locator('input[type="file"]').setInputFiles([foto, foto]);
  await expect(yugi.getByText("2 de 4")).toBeVisible();
  await yugi.getByText("Vertical", { exact: true }).click();
  await yugi.getByLabel(/Pie de foto/).fill(CAPTION);
  await yugi.getByRole("button", { name: "Publicar" }).click();
  await expect(yugi).toHaveURL(/\/publicaciones\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  postId = yugi.url().split("/").pop();

  const { data: photos } = await s.from("post_photos").select("width, height").eq("post_id", postId!).order("position");
  expect(photos).toEqual([{ width: 960, height: 1200 }, { width: 960, height: 1200 }]);

  // Joey la ve en su inicio, le da me gusta y comenta.
  const joey = await (await browser.newContext()).newPage();
  await login(joey, "joey@local.test");
  await joey.goto("/publicaciones");
  const card = joey.getByRole("article").filter({ hasText: CAPTION });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Me gusta" }).click();
  await expect(card.getByText("1 me gusta")).toBeVisible();
  await expect.poll(async () => (await s.from("posts").select("likes_count").eq("id", postId!).single()).data?.likes_count).toBe(1);

  await joey.goto(`/publicaciones/${postId}`);
  await joey.getByRole("textbox", { name: "Comentario" }).fill("¡Qué buena mesa!");
  await joey.getByRole("button", { name: "Enviar comentario" }).click();
  await expect(joey.getByRole("listitem").filter({ hasText: "¡Qué buena mesa!" })).toBeVisible();

  // Yugi recibe los dos avisos y ve su publicación en la pestaña Publicaciones de su perfil.
  const { data: avisos } = await s.from("notifications").select("kind").eq("user_id", authorId).like("url", `/publicaciones/${postId}%`);
  expect(avisos?.map((a) => a.kind).sort()).toEqual(["post_commented", "post_liked"]);
  await yugi.goto("/perfil");
  await yugi.getByRole("navigation", { name: "Secciones de tu perfil" }).getByRole("link", { name: /Publicaciones/ }).click();
  await expect(yugi.getByRole("list", { name: "Mis publicaciones" }).locator(`a[href="/publicaciones/${postId}"]`)).toBeVisible();

  // Y la borra: desaparece con sus fotos.
  await yugi.goto(`/publicaciones/${postId}`);
  await yugi.getByRole("button", { name: "Opciones de la publicación" }).click();
  await yugi.getByRole("button", { name: "Borrar publicación" }).click();
  await yugi.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(yugi).toHaveURL(/\/publicaciones$/);
  expect((await s.from("posts").select("id").eq("id", postId!)).data).toEqual([]);
  expect((await s.storage.from("posts").list(`${authorId}/${postId}`)).data).toEqual([]);
});
