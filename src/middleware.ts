import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // `_vercel` (script y eventos de Analytics) se sirve sin sesión: si el middleware lo
  // interceptara, redirigiría a /login y la analítica no contaría nada.
  matcher: ["/((?!_next/static|_next/image|_vercel|favicon.ico|icons|manifest.webmanifest|.*\\.(?:svg|png|jpg|webp)$).*)"],
};
