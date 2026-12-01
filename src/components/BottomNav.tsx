"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: { href: string; label: string; icon: string; also?: string[] }[] = [
  { href: "/torneos", label: "Torneos", icon: "🏆" },
  { href: "/ranking", label: "Ranking", icon: "📈", also: ["/jugadores"] },
  { href: "/mi-partida", label: "Mi partida", icon: "⚔️" },
  { href: "/perfil", label: "Perfil", icon: "👤" },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map((t) => {
          const active = [t.href, ...(t.also ?? [])].some((h) => pathname.startsWith(h));
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  active ? "text-brand" : "text-mute"
                }`}
              >
                <span aria-hidden className="text-lg leading-none">{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
