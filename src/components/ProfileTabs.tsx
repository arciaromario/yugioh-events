"use client";

import { usePathname } from "next/navigation";
import { TabBar, type Tab } from "@/components/TabBar";

/**
 * Pestañas del perfil (Perfil, Publicaciones, Plan, Editar, Opciones). Solo salen en las
 * pantallas que son pestaña: en las subpáginas (partidas, cara a cara…) no. Se quedan
 * pegadas bajo la AppBar al desplazar, como el buscador de cartas.
 */
export function ProfileTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const pathname = decodeURIComponent(usePathname());
  const active = tabs.find((t) => decodeURIComponent(t.href) === pathname);
  if (!active) return null;
  return (
    <div className="sticky top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-10 -mx-4 -my-2 bg-bg/95 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0">
      <TabBar tabs={tabs} active={active.key} label={label} />
    </div>
  );
}
