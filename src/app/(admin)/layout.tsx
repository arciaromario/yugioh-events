import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { LiveRefresh } from "@/components/LiveRefresh";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/types";

/**
 * Panel de administración (RF-71 a RF-78): solo admins, y es toda su app porque el admin
 * no juega (RF-114). Tiene su propio layout, distinto del de jugador. El middleware ya
 * redirige al resto; esto es la segunda barrera y Postgres, la definitiva (RNF-15).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!hasSupabaseEnv()) return <SetupNotice />;
  const { supabase, profile } = await getSessionProfile();
  if (!isAdmin(profile)) redirect("/torneos");
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", profile!.id).is("read_at", null);
  return (
    <AdminShell alias={profile!.alias} unread={count ?? 0}>
      <LiveRefresh userId={profile!.id} />
      {children}
    </AdminShell>
  );
}
