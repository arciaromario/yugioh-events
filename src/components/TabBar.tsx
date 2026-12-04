"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export interface Tab {
  key: string;
  label: string;
  href: string;
  /** Pequeño indicador opcional, p. ej. «3/4». */
  hint?: string;
}

/** Altura de la AppBar (3.5rem más su borde): las pestañas se pegan justo debajo. */
export const STICKY_TOP = "top-[calc(3.5rem+1px+env(safe-area-inset-top))]";
/** Lo que mide la barra de pestañas (3rem más su borde), para lo que se pega debajo de ella. */
export const STICKY_BELOW_TABS = "top-[calc(6.5rem+2px+env(safe-area-inset-top))]";

/** Clases de una pestaña al estilo móvil: texto, y una línea de color bajo la activa. */
export function tabClass(on: boolean) {
  return `relative flex min-h-12 items-center justify-center gap-1 px-3 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full ${
    on ? "text-brand after:bg-brand" : "text-mute hover:text-ink after:bg-transparent"
  }`;
}

/**
 * Pestañas al estilo móvil, con enlaces (cada pestaña tiene su URL): ocupan todo el
 * ancho con una línea bajo la activa y se quedan pegadas bajo la AppBar al desplazar.
 * Si no caben, se desplazan en horizontal y la activa se lleva a la vista al cargar.
 * `flush`: es lo primero de la pantalla y va pegada a la AppBar, sin hueco encima.
 * Tiene que ser hija directa del contenedor de la pantalla: dentro de un envoltorio propio
 * no se queda pegada al desplazar.
 */
export function TabBar({ tabs, active, label, flush = false, className = "" }: {
  tabs: Tab[]; active: string; label: string; flush?: boolean; className?: string;
}) {
  const current = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <nav
      aria-label={label}
      className={`sticky ${STICKY_TOP} z-10 -mx-4 overflow-x-auto border-b border-line bg-bg/95 backdrop-blur [scrollbar-width:none] ${flush ? "-mt-(--main-pt)" : ""} ${className}`}
    >
      <ul className="flex min-w-max text-sm font-semibold">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key} className="flex-1">
              <Link ref={on ? current : undefined} href={t.href} scroll={false} aria-current={on ? "page" : undefined} className={tabClass(on)}>
                {t.label}
                {t.hint && <span className="text-xs font-normal tabular-nums text-mute">{t.hint}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
