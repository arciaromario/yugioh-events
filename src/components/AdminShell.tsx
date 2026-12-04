"use client";

import { Bell, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { NavBar } from "./BottomNav";
import { ADMIN_MORE, ADMIN_NAV, isTabActive, type NavTab } from "./nav";

/** Grupos del menú lateral (pantallas anchas). */
const SIDE: { title: string; items: NavTab[] }[] = [
  { title: "Panel", items: ADMIN_NAV.tabs.filter((t) => t.href !== "/admin/mas") },
  { title: "Plataforma", items: ADMIN_MORE },
];

/**
 * Panel de administración (RF-71, RF-114). El admin no juega, así que su app no se parece
 * a la del jugador: cabecera oscura con el escudo, la campana y «Salir»; en el móvil, la
 * barra inferior genérica con sus propias pestañas (ADMIN_NAV), y en pantallas anchas un
 * menú lateral con todas las secciones.
 */
export function AdminShell({ alias, unread, children }: { alias: string; unread: number; children: ReactNode }) {
  const path = usePathname();
  const onAvisos = path.startsWith("/admin/avisos");

  return (
    <div
      className="min-h-dvh [--fab-bottom:calc(3.5rem_+_env(safe-area-inset-bottom)_+_1rem)] [--fab-max:64rem] lg:[--fab-bottom:calc(env(safe-area-inset-bottom)_+_1.5rem)]"
    >
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-bg focus:px-3 focus:py-2">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-20 bg-logo-night text-on-brand" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-3 lg:px-6">
          <Link href="/admin" className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-2">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-logo-gold text-logo-night">
              <ShieldCheck className="size-5" strokeWidth={2.25} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-logo text-base leading-tight font-bold">Administración</span>
              <span className="block truncate text-xs leading-tight opacity-80">{alias}</span>
            </span>
          </Link>
          <Link
            href="/admin/avisos"
            aria-current={onAvisos ? "page" : undefined}
            aria-label={unread > 0 ? `Avisos, ${unread} sin leer` : "Avisos"}
            className={`relative grid size-11 place-items-center rounded-lg hover:bg-on-brand/10 ${onAvisos ? "bg-on-brand/15" : ""}`}
          >
            <Bell aria-hidden className="size-5" />
            {unread > 0 && (
              <span aria-hidden className="absolute top-1 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-logo-gold px-1 text-xs leading-5 font-bold text-logo-night tabular-nums ring-2 ring-logo-night">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
          <form action={signOut}>
            <button className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold hover:bg-on-brand/10">
              <LogOut aria-hidden className="size-5" /> Salir
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-8 px-4 lg:px-6">
        <nav aria-label="Administración" className="sticky top-14 hidden w-56 shrink-0 self-start py-6 lg:block">
          {SIDE.map((g) => (
            <div key={g.title} className="mb-6">
              <p className="mb-2 px-3 text-xs font-semibold tracking-wide text-mute uppercase">{g.title}</p>
              <ul className="flex flex-col gap-1">
                {g.items.map((item) => {
                  const on = isTabActive(path, item);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={on ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold ${
                          on ? "bg-brand-solid/10 text-brand" : "text-ink hover:bg-card"
                        }`}
                      >
                        <Icon aria-hidden className={`size-5 shrink-0 ${on ? "" : "text-mute"}`} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* pb deja sitio a la barra inferior del móvil y a un FAB */}
        <main id="contenido" className="min-w-0 flex-1 pt-5 pb-40 lg:pt-8 lg:pb-32">{children}</main>
      </div>

      <div className="lg:hidden">
        <NavBar {...ADMIN_NAV} label="Administración" />
      </div>
    </div>
  );
}
