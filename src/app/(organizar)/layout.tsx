import { redirect } from "next/navigation";
import { AreaShell } from "@/components/AreaShell";
import { LiveRefresh } from "@/components/LiveRefresh";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize, isAdmin } from "@/lib/types";

/**
 * Área «Organizar torneos» (RF-65 a RF-70): organizadores y admins. El middleware ya
 * redirige al resto; esto es la segunda barrera y Postgres, la definitiva (RNF-15).
 */
export default async function OrganizarLayout({ children }: { children: React.ReactNode }) {
  if (!hasSupabaseEnv()) return <SetupNotice />;
  const { profile } = await getSessionProfile();
  if (!canOrganize(profile)) redirect("/torneos");
  return (
    <AreaShell area="organizar" canSwitch={isAdmin(profile)}>
      <LiveRefresh userId={profile!.id} />
      {children}
    </AreaShell>
  );
}
