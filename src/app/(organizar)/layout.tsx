import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { AreaShell } from "@/components/AreaShell";
import { LiveRefresh } from "@/components/LiveRefresh";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize, isAdmin } from "@/lib/types";

/**
 * Área «Organizar torneos» (RF-65 a RF-70): organizadores, que también juegan. Un admin
 * solo entra en la gestión de un torneo para arreglarlo, y la ve dentro de su panel de
 * administración (RF-114). El middleware ya redirige al resto; esto es la segunda
 * barrera y Postgres, la definitiva (RNF-15).
 */
export default async function OrganizarLayout({ children }: { children: React.ReactNode }) {
  if (!hasSupabaseEnv()) return <SetupNotice />;
  const { supabase, profile } = await getSessionProfile();
  const admin = isAdmin(profile);
  if (!canOrganize(profile) && !admin) redirect("/torneos");
  const body = (
    <>
      <LiveRefresh userId={profile!.id} />
      {children}
    </>
  );
  if (admin) {
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", profile!.id).is("read_at", null);
    return <AdminShell alias={profile!.alias} unread={count ?? 0}>{body}</AdminShell>;
  }
  return <AreaShell>{body}</AreaShell>;
}
