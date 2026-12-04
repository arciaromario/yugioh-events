"use client";

import { ArrowLeft, Bell } from "lucide-react";
import { LogoMark } from "./Logo";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Avatar } from "@/components/Avatar";

/** Sección de cada ruta y, en las pantallas secundarias, a dónde vuelve la flecha. */
const ROUTES: { match: RegExp; title: string; parent?: (path: string) => string }[] = [
  { match: /^\/publicaciones$/, title: "Publicaciones" },
  { match: /^\/publicaciones\/nueva$/, title: "Nueva publicación", parent: () => "/publicaciones" },
  { match: /^\/publicaciones\/[^/]+\/editar$/, title: "Editar publicación", parent: (p) => p.replace(/\/editar$/, "") },
  { match: /^\/publicaciones\/[^/]+$/, title: "Publicación", parent: () => "/publicaciones" },
  { match: /^\/torneos$/, title: "Torneos" },
  { match: /^\/torneos\/nuevo$/, title: "Nuevo torneo", parent: () => "/torneos?tab=organizo" },
  { match: /^\/torneos\/[^/]+$/, title: "Torneo", parent: () => "/torneos" },
  { match: /^\/ranking$/, title: "Ranking" },
  { match: /^\/jugadores$/, title: "Jugadores", parent: () => "/ranking" },
  { match: /^\/jugadores\/[^/]+\/partidas$/, title: "Partidas", parent: (p) => p.replace(/\/partidas$/, "") },
  { match: /^\/jugadores\/[^/]+\/publicaciones$/, title: "Publicaciones", parent: (p) => p.replace(/\/publicaciones$/, "") },
  { match: /^\/jugadores\/[^/]+\/cara-a-cara$/, title: "Cara a cara", parent: (p) => p.replace(/\/cara-a-cara$/, "") },
  { match: /^\/jugadores\/[^/]+$/, title: "Jugador", parent: () => "/jugadores" },
  { match: /^\/cartas$/, title: "Cartas", parent: () => "/decks" },
  { match: /^\/cartas\/[^/]+$/, title: "Carta", parent: () => "/cartas" },
  { match: /^\/decks$/, title: "Mis decks" },
  { match: /^\/decks\/nuevo$/, title: "Nuevo deck", parent: () => "/decks" },
  { match: /^\/decks\/[^/]+\/editar$/, title: "Editar deck", parent: (p) => p.replace(/\/editar$/, "") },
  { match: /^\/decks\/[^/]+\/publicar$/, title: "Publicar receta", parent: (p) => p.replace(/\/publicar$/, "") },
  { match: /^\/decks\/[^/]+$/, title: "Deck", parent: () => "/decks" },
  { match: /^\/recetas$/, title: "Recetas" },
  { match: /^\/recetas\/[^/]+$/, title: "Receta", parent: () => "/recetas" },
  { match: /^\/mi-partida$/, title: "Mi partida", parent: () => "/duelos" },
  { match: /^\/duelos$/, title: "Jugar" },
  { match: /^\/duelos\/nuevo$/, title: "Retar", parent: () => "/duelos" },
  { match: /^\/duelos\/[^/]+$/, title: "Duelo", parent: () => "/duelos" },
  { match: /^\/perfil\/editar$/, title: "Editar perfil", parent: () => "/perfil" },
  { match: /^\/perfil\/opciones$/, title: "Opciones", parent: () => "/perfil" },
  { match: /^\/perfil\/plan$/, title: "Mi plan", parent: () => "/perfil" },
  { match: /^\/perfil$/, title: "Mi perfil" },
  { match: /^\/avisos$/, title: "Avisos", parent: () => "/torneos" },
];

// Se activa al primer cambio de ruta dentro de la app: a partir de ahí,
// «volver» puede usar el historial como hace Flutter al hacer pop.
let navigatedInApp = false;

/**
 * Barra superior fija: volver (en pantallas secundarias) o el logo, el título de la
 * sección actual, la campana de avisos con los no leídos y el avatar del
 * usuario, que abre su perfil. Los organizadores gestionan cada torneo desde su página.
 */
export function AppBar({ alias, avatarUrl, unread = 0 }: {
  alias: string; avatarUrl: string | null; unread?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const route = ROUTES.find((r) => r.match.test(pathname));
  const parent = route?.parent?.(pathname);
  const onProfile = pathname.startsWith("/perfil");

  useEffect(() => {
    const first = pathname;
    return () => {
      if (first !== window.location.pathname) navigatedInApp = true;
    };
  }, [pathname]);

  const back = () => {
    if (navigatedInApp && window.history.length > 1) router.back();
    else router.push(parent ?? "/torneos");
  };

  return (
    <header
      className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-2">
        {parent ? (
          <button type="button" onClick={back} aria-label="Volver"
            className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-card">
            <ArrowLeft aria-hidden className="size-6" />
          </button>
        ) : (
          <Link href="/torneos" aria-label="Yugioh Events, inicio" className="flex size-11 shrink-0 items-center justify-center rounded-lg">
            <LogoMark size={32} />
          </Link>
        )}

        <p className="min-w-0 flex-1 truncate font-logo text-xl font-bold">{route?.title ?? "Yugioh Events"}</p>

        <Link
          href="/avisos"
          aria-label={unread ? `Avisos, ${unread} sin leer` : "Avisos"}
          aria-current={pathname === "/avisos" ? "page" : undefined}
          className={`relative flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-card ${pathname === "/avisos" ? "text-brand" : ""}`}
        >
          <Bell aria-hidden className="size-6" />
          {unread > 0 && (
            <span aria-hidden className="absolute top-1.5 right-1 flex min-w-5 items-center justify-center rounded-full bg-danger-solid px-1 text-xs font-bold leading-5 text-on-brand tabular-nums ring-2 ring-bg">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>

        <Link
          href="/perfil"
          aria-label="Tu perfil"
          aria-current={onProfile ? "page" : undefined}
          className="flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <AvatarRing alias={alias} avatarUrl={avatarUrl} on={onProfile} />
        </Link>
      </div>
    </header>
  );
}

function AvatarRing({ alias, avatarUrl, on }: { alias: string; avatarUrl: string | null; on: boolean }) {
  return (
    <span className={`rounded-full ring-2 ring-offset-2 ring-offset-bg ${on ? "ring-brand" : "ring-transparent"}`}>
      <Avatar alias={alias} url={avatarUrl} size={32} />
    </span>
  );
}
