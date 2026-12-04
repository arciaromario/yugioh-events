"use client";

import {
  ArrowLeft, Bell, CalendarRange, ChevronDown, ClipboardList, Gauge, LayoutDashboard, LogOut, Plus, ScrollText, Settings,
  Trophy, UsersRound, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/actions";
import { LogoMark } from "./Logo";

export type Area = "organizar" | "admin";

interface NavItem { href: string; label: string; icon: LucideIcon; exact?: boolean; also?: string[] }

/** Secciones de cada área de gestión (RF-65 a RF-78). */
const NAV: Record<Area, { title: string; items: NavItem[] }> = {
  organizar: {
    title: "Organizar torneos",
    items: [
      { href: "/organizar", label: "Mis torneos", icon: ClipboardList, exact: true },
      { href: "/organizar/nuevo", label: "Nuevo torneo", icon: Plus },
    ],
  },
  admin: {
    title: "Administración",
    items: [
      { href: "/admin", label: "Inicio", icon: LayoutDashboard, exact: true },
      { href: "/admin/usuarios", label: "Usuarios", icon: UsersRound },
      // La gestión de un torneo vive en /organizar/torneos/[id]: el admin entra ahí a arreglarlo.
      { href: "/admin/torneos", label: "Torneos", icon: Trophy, also: ["/organizar/torneos"] },
      { href: "/admin/configuracion", label: "Configuración", icon: Settings },
      { href: "/admin/temporadas", label: "Temporadas", icon: CalendarRange },
      { href: "/admin/elo", label: "Elo", icon: Gauge },
      { href: "/admin/bitacora", label: "Bitácora", icon: ScrollText },
      { href: "/admin/avisos", label: "Avisos", icon: Bell },
    ],
  },
};

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
const isActive = (path: string, item: NavItem) =>
  item.exact ? path === item.href : under(path, item.href) || (item.also ?? []).some((h) => under(path, h));

/**
 * Armazón de las áreas de gestión (RF-71): barra superior con el nombre del área, menú
 * lateral en pantallas anchas y menú desplegable en el móvil. Sin barra inferior: esa es
 * de la app de jugadores. El organizador vuelve a la app; el admin no juega (RF-114), así
 * que su área es toda su app y en su lugar tiene «Salir».
 */
export function AreaShell({ area, children }: { area: Area; children: ReactNode }) {
  const path = usePathname();
  const { title, items } = NAV[area];
  const current = items.find((i) => isActive(path, i)) ?? items[0];
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Se cierra al navegar, con Escape (devolviendo el foco) y al tocar fuera.
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    const onClick = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onClick); };
  }, [open]);

  const navList = () => (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const on = item === current;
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
  );

  return (
    <div
      className="min-h-dvh"
      style={{
        // El FAB de estas áreas va abajo del todo (no hay barra inferior) y se alinea con el contenido.
        "--fab-bottom": "calc(env(safe-area-inset-bottom) + 1rem)",
        "--fab-max": "64rem",
      } as React.CSSProperties}
    >
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-2 lg:px-4">
          {area === "organizar" && (
            <>
              <Link href="/torneos" className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand hover:bg-card">
                <ArrowLeft aria-hidden className="size-5" />
                <span>Volver a la app</span>
              </Link>
              <span aria-hidden className="mx-1 h-6 w-px bg-line" />
            </>
          )}
          <span className={`flex min-w-0 flex-1 items-center gap-2 ${area === "admin" ? "pl-2" : ""}`}>
            <LogoMark size={28} />
            <span className="truncate font-logo text-lg font-bold">{title}</span>
          </span>
          {area === "admin" && (
            <form action={signOut}>
              <button className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-card">
                <LogOut aria-hidden className="size-5" /> Salir
              </button>
            </form>
          )}
        </div>
      </header>

      <div className="mx-auto flex max-w-5xl gap-8 px-4 lg:px-4">
        <nav aria-label={title} className="sticky top-14 hidden w-56 shrink-0 self-start py-6 lg:block">
          {navList()}
        </nav>

        <div className="min-w-0 flex-1 pt-4 pb-32 lg:pt-6">
          {/* Menú desplegable del móvil: muestra la sección actual y abre las demás */}
          <div className="relative mb-5 lg:hidden">
            <button
              ref={button}
              type="button"
              aria-expanded={open}
              aria-controls="area-menu"
              onClick={() => setOpen((v) => !v)}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-card px-4 text-left font-semibold"
            >
              <current.icon aria-hidden className="size-5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1 truncate">{current.label}</span>
              <span className="text-xs font-normal text-mute">Secciones</span>
              <ChevronDown aria-hidden className={`size-5 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div ref={menu} id="area-menu" className="absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-line bg-bg p-2 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)]">
                <nav aria-label={title}>{navList()}</nav>
              </div>
            )}
          </div>
          <main id="contenido">{children}</main>
        </div>
      </div>
    </div>
  );
}
