import { chromium } from "playwright";
const SP = process.argv[2];
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
for (const scheme of ["light","dark"]) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, deviceScaleFactor: 1 })).newPage();
  p.on("pageerror", e => console.log("PAGEERR", e.message));
  await p.goto("http://localhost:3100/login");
  await p.getByLabel("Email", { exact: true }).fill(`yugi@local.test`); await p.getByLabel("Contraseña", { exact: true }).fill("duelo1234");
  await p.getByLabel("Contraseña", { exact: true }).press("Enter"); await p.waitForURL(u => !u.pathname.startsWith("/login"), { timeout: 60000 });
  await p.goto("http://localhost:3100/perfil"); await p.waitForLoadState("networkidle");
  await p.mouse.wheel(0, 380); await p.waitForTimeout(300);
  await p.screenshot({ path: `${SP}/soc-bar-${scheme}.png` });
  await p.getByRole("button", { name: /seguidores/ }).click();
  await p.getByRole("dialog").getByText("Bakura").waitFor();
  await p.screenshot({ path: `${SP}/soc-followers-${scheme}.png` });
  // Seguir a Bakura desde la lista y comprobar el contador «siguiendo»
  await p.getByRole("button", { name: "Seguir a Bakura" }).click(); await p.waitForTimeout(800);
  await p.keyboard.press("Escape");
  console.log(scheme, "siguiendo:", await p.getByRole("button", { name: /siguiendo/ }).first().textContent());
  await p.getByRole("button", { name: "Seguir a Bakura" }).count().then(n => console.log("tras cerrar, botón Seguir a Bakura fuera del panel:", n));
  await p.goto("http://localhost:3100/publicaciones/00000000-0000-4000-8000-0000000000e1"); await p.waitForLoadState("networkidle");
  await p.screenshot({ path: `${SP}/soc-post-${scheme}.png` });
  await p.getByRole("button", { name: "4 me gusta" }).click();
  await p.getByRole("dialog", { name: "Me gusta" }).getByText("Kaiba").waitFor();
  await p.screenshot({ path: `${SP}/soc-likers-${scheme}.png` });
  // deshacer el seguir a Bakura
  await p.getByRole("dialog").getByRole("link", { name: /Kaiba/ }).count();
}
await b.close();
