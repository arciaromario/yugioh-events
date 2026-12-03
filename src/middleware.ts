import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // `_vercel` (script y eventos de Analytics) se sirve sin sesión: si el middleware lo
  // interceptara, redirigiría a /login y la analítica no contaría nada. Lo mismo con
  // `.well-known` (assetlinks.json de la app Android): Chrome lo pide sin sesión. Y `sw.js`
  // (service worker) y `api/push` (la llama Postgres, protegida por su propio secreto).
  matcher: ["/((?!_next/static|_next/image|_vercel|\\.well-known|sw\\.js|api/push|favicon.ico|icons|manifest.webmanifest|.*\\.(?:svg|png|jpg|webp)$).*)"],
};
