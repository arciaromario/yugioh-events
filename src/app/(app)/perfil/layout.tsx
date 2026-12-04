import type { ReactNode } from "react";
import { ProfileTabs } from "@/components/ProfileTabs";
import { getSessionProfile } from "@/lib/supabase/server";

/** Tu perfil con pestañas: Perfil, Publicaciones, Guardadas, Plan, Editar y Opciones. */
export default async function PerfilLayout({ children }: { children: ReactNode }) {
  const { supabase, user, profile } = await getSessionProfile();
  const player = profile?.role !== "admin";
  const { count } = player && user
    ? await supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", user.id).is("hidden_at", null)
    : { count: null };
  const tabs = [
    { key: "perfil", label: "Perfil", href: "/perfil" },
    ...(player ? [
      { key: "publicaciones", label: "Publicaciones", href: "/perfil/publicaciones", hint: count ? String(count) : undefined },
      { key: "guardadas", label: "Guardadas", href: "/perfil/guardadas" },
      { key: "plan", label: "Plan", href: "/perfil/plan" },
    ] : []),
    { key: "editar", label: "Editar", href: "/perfil/editar" },
    { key: "opciones", label: "Opciones", href: "/perfil/opciones" },
  ];
  return (
    <div className="flex flex-col gap-5">
      <ProfileTabs tabs={tabs} label="Secciones de tu perfil" />
      <div>{children}</div>
    </div>
  );
}
