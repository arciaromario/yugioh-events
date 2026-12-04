"use client";

import { ArrowLeft, ChevronDown, ClipboardList, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark } from "./Logo";

interface NavItem { href: string; label: string; icon: LucideIcon; exact?: boolean }

const TITLE = "Organizar torneos";

/** Secciones del área de organizar (RF-65 a RF-70). */
const ITEMS: NavItem[] = [
  { href: "/organizar", label: "Mis torneos", icon: ClipboardList, exact: true },
  { href: "/organizar/nuevo", label: "Nuevo torneo", icon: Plus },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
const isActive = (path: string, item: NavItem) => (item.exact ? path === item.href : under(path, item.href));

/**
 * Armazón del área de organizar (RF-71): barra superior para volver a la app (el
 * organizador también juega), menú lateral en pantallas anchas y desplegable en el móvil.
 * El admin tiene su propio panel (AdminShell).
 */
export function AreaShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const title = TITLE;
  const items = ITEMS;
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
          <Link href="/torneos" className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand hover:bg-card">
            <ArrowLeft aria-hidden className="size-5" />
            <span>Volver a la app</span>
          </Link>
          <span aria-hidden className="mx-1 h-6 w-px bg-line" />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <LogoMark size={28} />
            <span className="truncate font-logo text-lg font-bold">{title}</span>
          </span>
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
