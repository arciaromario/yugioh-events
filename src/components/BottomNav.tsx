"use client";

import { Layers, Swords, TrendingUp, Trophy, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Tab = { href: string; label: string; icon: LucideIcon; also?: string[]; not?: string[] };

/** Cada pestaña está activa en su ruta y en las de `also` (salvo las de `not`). */
const LEFT: Tab[] = [
  { href: "/torneos", label: "Torneos", icon: Trophy },
  { href: "/ranking", label: "Ranking", icon: TrendingUp, also: ["/jugadores"] },
];
/** La acción principal del jugador: va en el centro, más grande y sobresaliendo de la barra. */
const PLAY: Tab = { href: "/duelos", label: "Jugar", icon: Swords, also: ["/mi-partida"] };
const RIGHT: Tab[] = [
  { href: "/cartas", label: "Cartas", icon: Search },
  { href: "/decks", label: "Decks", icon: Layers },
];

const isActive = (pathname: string, { href, also, not }: Tab) =>
  [href, ...(also ?? [])].some((h) => pathname.startsWith(h)) && !(not ?? []).some((h) => pathname.startsWith(h));

/**
 * Barra inferior del jugador. Las áreas de organizar y de administración tienen la
 * suya propia (AreaShell), así que aquí solo van las secciones del jugador.
 */
export function BottomNav() {
  const pathname = usePathname();
  const playActive = isActive(pathname, PLAY);

  const tab = (t: Tab) => {
    const active = isActive(pathname, t);
    const Icon = t.icon;
    return (
      <li key={t.href}>
        <Link
          href={t.href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-semibold ${
            active ? "text-brand" : "text-mute hover:text-ink"
          }`}
        >
          <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
          {t.label}
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {LEFT.map(tab)}
        <li className="flex justify-center">
          <Link
            href={PLAY.href}
            aria-current={playActive ? "page" : undefined}
            className="group -mt-6 flex flex-col items-center gap-1 rounded-2xl text-xs font-semibold"
          >
            {/* El anillo del color del fondo recorta la línea superior de la barra alrededor del botón. */}
            <span
              aria-hidden
              className={`grid size-16 place-items-center rounded-full bg-brand-solid text-on-brand ring-4 ring-bg shadow-[0_8px_20px_-6px_rgb(0_0_0/0.45)] transition-transform group-hover:bg-brand-solid/90 group-active:scale-95 ${
                playActive ? "outline-2 outline-offset-2 outline-brand" : ""
              }`}
            >
              <Swords className="size-7" strokeWidth={2.25} />
            </span>
            <span className={playActive ? "text-brand" : "text-ink"}>{PLAY.label}</span>
          </Link>
        </li>
        {RIGHT.map(tab)}
      </ul>
    </nav>
  );
}
