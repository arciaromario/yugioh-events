"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PLAYER_NAV, isTabActive, type NavConfig, type NavTab } from "./nav";

/**
 * Barra inferior genérica: las pestañas se reparten a los lados y, si hay
 * `primary`, va en el centro como botón redondo más grande que sobresale.
 * La configuración vive en ./nav.ts.
 */
export function NavBar({ tabs, primary, label = "Principal" }: NavConfig & { label?: string }) {
  const pathname = usePathname();
  const half = Math.ceil(tabs.length / 2);
  const items: (NavTab & { main?: boolean })[] = primary
    ? [...tabs.slice(0, half), { ...primary, main: true }, ...tabs.slice(half)]
    : tabs;

  return (
    <nav
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((t) => {
          const active = isTabActive(pathname, t);
          const Icon = t.icon;
          if (t.main) {
            return (
              <li key={t.href} className="flex justify-center">
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className="group -mt-6 flex flex-col items-center gap-1 rounded-2xl text-xs font-semibold"
                >
                  {/* El anillo del color del fondo recorta la línea superior de la barra alrededor del botón. */}
                  <span
                    aria-hidden
                    className={`grid size-16 place-items-center rounded-full bg-brand-solid text-on-brand ring-4 ring-bg shadow-[0_8px_20px_-6px_rgb(0_0_0/0.45)] transition-transform group-hover:bg-brand-solid/90 group-active:scale-95 ${
                      active ? "outline-2 outline-offset-2 outline-brand" : ""
                    }`}
                  >
                    <Icon className="size-7" strokeWidth={2.25} />
                  </span>
                  <span className={active ? "text-brand" : "text-ink"}>{t.label}</span>
                </Link>
              </li>
            );
          }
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
        })}
      </ul>
    </nav>
  );
}

/** Barra del jugador. El panel de administración usa NavBar con ADMIN_NAV; organizar usa AreaShell. */
export function BottomNav() {
  return <NavBar {...PLAYER_NAV} />;
}
