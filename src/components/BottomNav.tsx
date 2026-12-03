"use client";

import { Layers, Swords, TrendingUp, Trophy, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Cada pestaña está activa en su ruta y en las de `also` (salvo las de `not`). */
const TABS: { href: string; label: string; icon: LucideIcon; also?: string[]; not?: string[] }[] = [
  { href: "/torneos", label: "Torneos", icon: Trophy, also: ["/admin/nuevo"] },
  { href: "/ranking", label: "Ranking", icon: TrendingUp, also: ["/jugadores", "/admin/temporadas"] },
  { href: "/cartas", label: "Cartas", icon: Search },
  { href: "/decks", label: "Decks", icon: Layers, also: ["/recetas"] },
  { href: "/duelos", label: "Jugar", icon: Swords, also: ["/mi-partida"] },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ href, label, icon: Icon, also, not }) => {
          const active =
            [href, ...(also ?? [])].some((h) => pathname.startsWith(h)) && !(not ?? []).some((h) => pathname.startsWith(h));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-semibold ${
                  active ? "text-brand" : "text-mute"
                }`}
              >
                <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
