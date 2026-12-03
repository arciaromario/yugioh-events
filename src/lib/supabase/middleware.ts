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

  // Áreas de gestión (RF-71): /admin solo para admins y /organizar para organizadores y
  // admins. Al resto se les devuelve a la app; Postgres rechaza igualmente sus acciones.
  const path = request.nextUrl.pathname;
  const area = /^\/admin(\/|$)/.test(path) ? "admin" : /^\/organizar(\/|$)/.test(path) ? "organizar" : null;
  if (user && area) {
    const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
    const allowed = profile?.is_active && (profile.role === "admin" || (area === "organizar" && profile.role === "organizer"));
    if (!allowed) {
      const url = request.nextUrl.clone();
      url.pathname = "/torneos";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }
  return response;
}
