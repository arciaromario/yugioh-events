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

/**
 * Barra de pestañas con enlaces (cada pestaña tiene su URL). Si no caben, se
 * desplaza en horizontal y la pestaña activa se lleva a la vista al cargar.
 */
export function TabBar({ tabs, active, label }: { tabs: Tab[]; active: string; label: string }) {
  const current = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 rounded-lg bg-card p-1 text-sm font-semibold">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key}>
              <Link
                ref={on ? current : undefined}
                href={t.href}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center gap-1.5 rounded-md px-3.5 whitespace-nowrap ${
                  on ? "bg-bg text-ink shadow-sm" : "text-mute hover:text-ink"
                }`}
              >
                {t.label}
                {t.hint && <span className={`text-xs tabular-nums ${on ? "text-mute" : "text-mute/80"}`}>{t.hint}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
