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

  // Administración (RF-71, RF-114): /admin solo para admins. El admin no juega, así que un
  // enlace a un torneo de la app (un aviso, por ejemplo) lo lleva a ese torneo en su panel.
  // El área /organizar ya no existe: la gestión vive en la página del torneo, y sus
  // enlaces antiguos llevan a su sitio nuevo. Postgres rechaza igualmente lo que cada rol
  // no puede hacer.
  const path = request.nextUrl.pathname;
  const inAdmin = /^\/admin(\/|$)/.test(path);
  const oldArea = path.match(/^\/organizar(?:\/(nuevo|torneos\/([^/]+)))?\/?$/);
  const tournamentId = path.match(/^\/torneos\/([^/]+)\/?$/)?.[1];
  const isTournament = tournamentId && tournamentId !== "nuevo";
  if (user && (inAdmin || oldArea || isTournament)) {
    const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
    const admin = profile?.is_active && profile.role === "admin";
    let target: string | null = null;
    let keepSearch = false;
    if (oldArea) {
      const id = oldArea[2];
      if (id) target = admin ? `/admin/torneos/${id}` : `/torneos/${id}`;
      else target = admin ? "/admin/torneos" : oldArea[1] ? "/torneos/nuevo" : "/torneos?tab=organizo";
    } else if (inAdmin && !admin) {
      target = "/torneos";
    } else if (isTournament && admin) {
      target = `/admin/torneos/${tournamentId}`;
      keepSearch = true;
    }
    if (target) {
      const url = request.nextUrl.clone();
      const [pathname, search] = target.split("?");
      url.pathname = pathname;
      url.search = search ? `?${search}` : keepSearch ? url.search : "";
      return NextResponse.redirect(url);
    }
  }
  return response;
}
