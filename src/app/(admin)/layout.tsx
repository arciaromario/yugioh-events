import { redirect } from "next/navigation";
import { AreaShell } from "@/components/AreaShell";
import { LiveRefresh } from "@/components/LiveRefresh";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/types";

/**
 * Área de administración (RF-71 a RF-78): solo admins, y es toda su app porque el admin
 * no juega (RF-114). El middleware ya redirige al resto; esto es la segunda barrera y
 * Postgres, la definitiva (RNF-15).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!hasSupabaseEnv()) return <SetupNotice />;
  const { profile } = await getSessionProfile();
  if (!isAdmin(profile)) redirect("/torneos");
  return (
    <AreaShell area="admin">
      <LiveRefresh userId={profile!.id} />
      {children}
    </AreaShell>
  );
}
