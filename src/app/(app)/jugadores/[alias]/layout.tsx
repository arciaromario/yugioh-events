import type { ReactNode } from "react";
import { ProfileTabs } from "@/components/ProfileTabs";
import { getSessionProfile } from "@/lib/supabase/server";

/** Perfil de otro jugador con pestañas: Perfil y Publicaciones. */
export default async function JugadorLayout({ children, params }: { children: ReactNode; params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase } = await getSessionProfile();
  const { data: player } = await supabase.from("profiles").select("id, alias, role").eq("alias", decodeURIComponent(alias)).maybeSingle();
  if (!player || player.role === "admin") return <>{children}</>;
  const { count } = await supabase.from("posts").select("id", { count: "exact", head: true }).eq("author_id", player.id).is("hidden_at", null);
  const base = `/jugadores/${encodeURIComponent(player.alias)}`;
  const tabs = [
    { key: "perfil", label: "Perfil", href: base },
    { key: "publicaciones", label: "Publicaciones", href: `${base}/publicaciones`, hint: count ? String(count) : undefined },
  ];
  return (
    <div className="flex flex-col gap-5">
      <ProfileTabs tabs={tabs} label={`Secciones del perfil de ${player.alias}`} />
      <div>{children}</div>
    </div>
  );
}
