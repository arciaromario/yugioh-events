"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Tab } from "@/components/TabBar";

/**
 * Pestañas del perfil (Perfil, Publicaciones, Plan, Editar, Opciones) al estilo móvil:
 * ocupan todo el ancho, con una línea bajo la activa, y se quedan pegadas bajo la AppBar.
 * Solo salen en las pantallas que son pestaña: en las subpáginas (partidas, cara a cara…) no.
 */
export function ProfileTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const pathname = decodeURIComponent(usePathname());
  const active = tabs.find((t) => decodeURIComponent(t.href) === pathname);
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active?.key]);
  if (!active) return null;

  return (
    <nav
      aria-label={label}
      className="sticky top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-10 -mx-4 -mt-(--main-pt) overflow-x-auto border-b border-line bg-bg/95 backdrop-blur [scrollbar-width:none] sm:mx-0"
    >
      <ul className="flex min-w-max text-sm font-semibold">
        {tabs.map((t) => {
          const on = t.key === active.key;
          return (
            <li key={t.key} className="flex-1">
              <Link
                ref={on ? current : undefined}
                href={t.href}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={`relative flex min-h-12 items-center justify-center gap-1 px-3 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
                  on ? "text-brand" : "text-mute hover:text-ink"
                }`}
              >
                {t.label}
                {t.hint && <span className="text-xs font-normal tabular-nums text-mute">{t.hint}</span>}
                <span aria-hidden className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full ${on ? "bg-brand" : "bg-transparent"}`} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
