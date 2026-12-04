import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const isLocal = (url: string | undefined) => !!url && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);

/**
 * Las pruebas crean y borran datos: solo se ejecutan contra Supabase local. Lee la URL
 * y la clave de servicio de `supabase status` y se niega a seguir si la app
 * (.env.local) apunta a otro sitio.
 */
export default function globalSetup() {
  let env: Record<string, string> = {};
  try {
    const out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    env = Object.fromEntries(
      out.split("\n").map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => [m[1], m[2]]),
    );
  } catch {
    throw new Error("Supabase local no está en marcha: ejecuta `bun run db:start` antes de `npm run e2e`.");
  }
  if (!isLocal(env.API_URL) || !env.SERVICE_ROLE_KEY) throw new Error("No encuentro Supabase local en `supabase status`.");

  let appUrl: string | undefined;
  try {
    appUrl = readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1]?.trim();
  } catch {
    // Sin .env.local la app no arranca; lo dirá Next.
  }
  if (!isLocal(appUrl)) throw new Error(".env.local debe apuntar a Supabase local para ejecutar las pruebas.");

  process.env.E2E_SUPABASE_URL = env.API_URL;
  process.env.E2E_SERVICE_KEY = env.SERVICE_ROLE_KEY;
}
