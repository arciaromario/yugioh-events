import { BadgeCheck, CalendarRange, Flag, Gauge, Images, Layers, LayoutDashboard, Menu, ScrollText, Settings, Swords, TrendingUp, Trophy, UsersRound, type LucideIcon } from "lucide-react";

/**
 * Configuración de la barra inferior (sin "use client": la pueden importar también
 * los componentes de servidor, como Fab).
 *
 * Para cambiar las pestañas del jugador, edita PLAYER_NAV. Otra área que quiera su
 * propia barra define su configuración igual y la pasa a <NavBar /> desde un
 * componente de cliente (los iconos no se pueden pasar desde el servidor).
 */
export type NavTab = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Otras rutas en las que la pestaña también cuenta como activa. */
  also?: string[];
  /** Rutas que no la activan aunque empiecen por `href` o `also`. */
  not?: string[];
};

export type NavConfig = {
  /** Pestañas normales; se reparten a los dos lados del botón principal. */
  tabs: NavTab[];
  /** Acción principal: va en el centro, más grande y sobresaliendo de la barra. */
  primary?: NavTab;
};

export const PLAYER_NAV: NavConfig = {
  tabs: [
    // «Fotos» en la barra (no cabe «Publicaciones» en cinco huecos a 390 px); la sección se titula Publicaciones.
    { href: "/publicaciones", label: "Fotos", icon: Images },
    { href: "/torneos", label: "Torneos", icon: Trophy },
    { href: "/ranking", label: "Ranking", icon: TrendingUp, also: ["/jugadores"] },
    // El buscador de cartas vive dentro de Decks (pestaña «Cartas»).
    { href: "/decks", label: "Decks", icon: Layers, also: ["/recetas", "/cartas"] },
  ],
  primary: { href: "/duelos", label: "Jugar", icon: Swords, also: ["/mi-partida"] },
};

/** Secciones del panel de administración que no caben en la barra: van en «Más». */
export const ADMIN_MORE: NavTab[] = [
  { href: "/admin/suscripciones", label: "Suscripciones", icon: BadgeCheck },
  { href: "/admin/denuncias", label: "Denuncias", icon: Flag },
  { href: "/admin/configuracion", label: "Configuración", icon: Settings },
  { href: "/admin/temporadas", label: "Temporadas", icon: CalendarRange },
  { href: "/admin/elo", label: "Elo", icon: Gauge },
  { href: "/admin/bitacora", label: "Bitácora", icon: ScrollText },
];

/**
 * Barra del panel de administración (RF-71, RF-114): el admin no juega, así que no
 * comparte pestañas con el jugador. Sin botón principal: la acción de cada pantalla
 * va en su FAB.
 */
export const ADMIN_NAV: NavConfig = {
  tabs: [
    { href: "/admin", label: "Inicio", icon: LayoutDashboard,
      not: ["/admin/usuarios", "/admin/torneos", "/admin/avisos", "/admin/mas", ...ADMIN_MORE.map((t) => t.href)] },
    { href: "/admin/usuarios", label: "Usuarios", icon: UsersRound },
    { href: "/admin/torneos", label: "Torneos", icon: Trophy },
    { href: "/admin/mas", label: "Más", icon: Menu, also: ADMIN_MORE.map((t) => t.href) },
  ],
};

export function isTabActive(pathname: string, { href, also, not }: NavTab): boolean {
  return [href, ...(also ?? [])].some((h) => pathname.startsWith(h)) && !(not ?? []).some((h) => pathname.startsWith(h));
}

/**
 * Distancia desde abajo para lo que flota sobre la barra (FAB, avisos): la barra
 * mide 3.5rem y el botón principal sobresale 1.5rem, más el margen. Las áreas sin
 * barra inferior la cambian con la variable CSS --fab-bottom.
 */
export const ABOVE_BOTTOM_NAV = "calc(3.5rem + env(safe-area-inset-bottom) + 2.25rem)";
