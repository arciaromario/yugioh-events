import { Layers, Search, Swords, TrendingUp, Trophy, type LucideIcon } from "lucide-react";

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
    { href: "/torneos", label: "Torneos", icon: Trophy },
    { href: "/ranking", label: "Ranking", icon: TrendingUp, also: ["/jugadores"] },
    { href: "/cartas", label: "Cartas", icon: Search },
    { href: "/decks", label: "Decks", icon: Layers, also: ["/recetas"] },
  ],
  primary: { href: "/duelos", label: "Jugar", icon: Swords, also: ["/mi-partida"] },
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
