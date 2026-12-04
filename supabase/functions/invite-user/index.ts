// Invitar usuarios por correo (RF-113).
//
// Auth solo deja invitar con la clave de servicio. Supabase la pone dentro de cada Edge
// Function (SUPABASE_SERVICE_ROLE_KEY), así que no hace falta guardarla en Vercel. La
// función comprueba con el token de quien llama que es un admin activo antes de usarla.
//
// POST { action: "invite", email, alias, redirectTo }  → { userId }
// POST { action: "resend", userId, email, redirectTo } → { ok: true }
// Errores: { error } con estado 4xx/5xx.
// Sin dependencias: llama directamente a las API de Auth y de datos de Supabase.

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f-]{36}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const asService = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };

/** El enlace del correo solo puede volver a /auth/confirm de la app (Auth valida además su lista de URL). */
function validRedirect(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    return (u.protocol === "https:" || u.protocol === "http:") && u.pathname === "/auth/confirm" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Invita con la API de administración de Auth (lo mismo que auth.admin.inviteUserByEmail). */
async function invite(email: string, redirectTo: string, data?: Record<string, string>) {
  const res = await fetch(`${URL_}/auth/v1/invite?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST", headers: asService, body: JSON.stringify({ email, data }),
  });
  const body = await res.json().catch(() => ({}));
  const message: string = body.msg ?? body.message ?? body.error_description ?? body.error ?? "";
  return { ok: res.ok, id: body.id as string | undefined, message, status: res.status };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  // ¿Quién llama? Con su propio token, nunca con la clave de servicio.
  const auth = req.headers.get("Authorization") ?? "";
  const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  const user = who.ok ? await who.json() : null;
  if (!user?.id) return json({ error: "Inicia sesión" }, 401);

  const prof = await fetch(`${URL_}/rest/v1/profiles?id=eq.${user.id}&select=role,is_active`, { headers: asService });
  const [me] = prof.ok ? await prof.json() : [];
  if (me?.role !== "admin" || !me.is_active) return json({ error: "Solo un admin puede invitar usuarios" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Petición no válida" }, 400);
  }
  const email = String(body.email ?? "").trim().toLowerCase();
  const redirectTo = validRedirect(body.redirectTo);
  if (!EMAIL.test(email)) return json({ error: "Escribe un email válido" }, 400);
  if (!redirectTo) return json({ error: "Enlace de vuelta no válido" }, 400);

  if (body.action === "invite") {
    const alias = String(body.alias ?? "").trim();
    if (!/^[a-zA-Z0-9_]{2,20}$/.test(alias)) return json({ error: "Alias no válido" }, 400);
    const sent = await invite(email, redirectTo, { alias });
    if (!sent.ok || !sent.id) {
      const exists = sent.status === 422 || /already|registered|exists/i.test(sent.message);
      return json({ error: exists ? "Ya hay una cuenta con ese email" : `No se pudo enviar: ${sent.message || "error desconocido"}` }, exists ? 409 : 502);
    }
    return json({ userId: sent.id });
  }

  if (body.action === "resend") {
    const id = String(body.userId ?? "");
    const found = UUID.test(id) ? await fetch(`${URL_}/auth/v1/admin/users/${id}`, { headers: asService }) : null;
    const account = found?.ok ? await found.json() : null;
    if (!account || account.email?.toLowerCase() !== email) return json({ error: "Usuario no encontrado" }, 404);
    if (account.last_sign_in_at) {
      return json({ error: "Ya ha entrado alguna vez: si olvidó la contraseña, que la recupere desde el inicio de sesión" }, 409);
    }
    const sent = await invite(email, redirectTo);
    if (!sent.ok) return json({ error: `No se pudo reenviar: ${sent.message || "error desconocido"}` }, 502);
    return json({ ok: true });
  }

  return json({ error: "Acción desconocida" }, 400);
});
