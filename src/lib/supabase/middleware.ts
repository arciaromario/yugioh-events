import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv, SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

const PUBLIC_PATHS = ["/login", "/registro", "/auth", "/recuperar"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!hasSupabaseEnv()) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  const isPublic = PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Áreas de gestión (RF-71, RF-114): /admin solo para admins; /organizar para
  // organizadores, y un admin solo entra en la gestión de un torneo (/organizar/torneos/…)
  // para arreglarlo. Que el admin no use la app de jugadores lo resuelve su layout, que ya
  // carga el perfil. Postgres rechaza igualmente lo que cada rol no puede hacer.
  const path = request.nextUrl.pathname;
  const inAdmin = /^\/admin(\/|$)/.test(path);
  const inOrganizar = /^\/organizar(\/|$)/.test(path);
  if (user && (inAdmin || inOrganizar)) {
    const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
    const role = profile?.is_active ? profile.role : null;
    let target: string | null = null;
    if (role === "admin") {
      if (inOrganizar && !/^\/organizar\/torneos\/[^/]+/.test(path)) target = "/admin/torneos";
    } else if (inAdmin || role !== "organizer") {
      target = "/torneos";
    }
    if (target) {
      const url = request.nextUrl.clone();
      url.pathname = target;
      url.search = "";
      return NextResponse.redirect(url);
    }
  }
  return response;
}
