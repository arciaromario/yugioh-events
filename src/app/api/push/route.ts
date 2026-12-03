import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import * as webpush from "web-push";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { VAPID_PUBLIC_KEY } from "@/lib/push";

/**
 * Envía una notificación push. La llama Postgres (trigger notifications_push, con
 * pg_net) cada vez que se crea un aviso, con las suscripciones del jugador incluidas,
 * así esta ruta no necesita la clave service_role. Ver docs/notificaciones.html.
 */
export const runtime = "nodejs";

interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
interface Payload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  subscriptions?: Subscription[];
}

/** Valor de una variable de entorno sin espacios ni comillas pegadas por error. */
const env = (name: string) => process.env[name]?.trim().replace(/^["']|["']$/g, "") || undefined;

function sameSecret(a: string | null, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const secret = env("PUSH_WEBHOOK_SECRET");
  const privateKey = env("VAPID_PRIVATE_KEY");
  if (!secret || !privateKey) return Response.json({ error: "Push sin configurar" }, { status: 503 });
  if (!sameSecret(request.headers.get("x-push-secret"), secret)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  let data: Payload;
  try {
    data = (await request.json()) as Payload;
  } catch {
    return Response.json({ error: "JSON no válido" }, { status: 400 });
  }
  const subscriptions = (data.subscriptions ?? []).filter((s) => s?.endpoint?.startsWith("https://") && s.keys);
  if (subscriptions.length === 0) return Response.json({ sent: 0 });

  try {
    webpush.setVapidDetails(env("VAPID_SUBJECT") ?? "https://yugioh-events.vercel.app", VAPID_PUBLIC_KEY.trim(), privateKey);
  } catch (e) {
    // Clave VAPID o VAPID_SUBJECT mal configurados en Vercel: el motivo queda en la
    // respuesta (visible en net._http_response de Supabase) sin mostrar la clave.
    const reason = e instanceof Error ? e.message : String(e);
    console.error("VAPID mal configurado:", reason);
    return Response.json({ error: `VAPID mal configurado: ${reason}` }, { status: 500 });
  }
  const payload = JSON.stringify({
    title: data.title ?? "Yugioh Events",
    body: data.body ?? "",
    url: data.url?.startsWith("/") ? data.url : "/avisos",
    tag: data.tag,
  });

  const results = await Promise.allSettled(
    subscriptions.map((s) => webpush.sendNotification(s, payload, { TTL: 60 * 60 * 24, urgency: "high" })),
  );

  // Web Push responde 404/410 cuando el dispositivo ya no existe (desinstalada, permiso
  // retirado…): se borra para no volver a intentarlo.
  const gone = results.flatMap((r, i) => {
    const code = r.status === "rejected" ? (r.reason as { statusCode?: number })?.statusCode : undefined;
    return code === 404 || code === 410 ? [subscriptions[i].endpoint] : [];
  });
  if (gone.length > 0) {
    try {
      const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
      const { error } = await supabase.rpc("prune_push_subscriptions", { p_secret: secret, p_endpoints: gone });
      if (error) throw new Error(error.message);
    } catch (e) {
      console.error("No se pudieron borrar las suscripciones caducadas:", e instanceof Error ? e.message : e);
    }
  }

  const failed = results.filter((r) => r.status === "rejected");
  for (const r of failed) {
    const reason = (r as PromiseRejectedResult).reason as { statusCode?: number; body?: string };
    if (reason?.statusCode !== 404 && reason?.statusCode !== 410) console.error("Push fallido:", reason?.statusCode, reason?.body);
  }
  return Response.json({ sent: results.length - failed.length, failed: failed.length, pruned: gone.length });
}
