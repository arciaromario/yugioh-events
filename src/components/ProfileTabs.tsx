"use client";

import { usePathname } from "next/navigation";
import { TabBar, type Tab } from "@/components/TabBar";

/**
 * Pestañas del perfil (Perfil, Publicaciones, Plan, Editar, Opciones), pegadas a la AppBar.
 * Solo salen en las pantallas que son pestaña: en las subpáginas (partidas, cara a cara…) no.
 */
export function ProfileTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const pathname = decodeURIComponent(usePathname());
  const active = tabs.find((t) => decodeURIComponent(t.href) === pathname);
  if (!active) return null;
  return <TabBar tabs={tabs} active={active.key} label={label} flush />;
}
