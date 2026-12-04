import { LogOut, UserX } from "lucide-react";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { AndroidAppBanner } from "@/components/AndroidAppBanner";
import { AndroidUpdateBanner } from "@/components/AndroidUpdateBanner";
import { AppBar } from "@/components/AppBar";
import { BottomNav } from "@/components/BottomNav";
import { LiveRefresh } from "@/components/LiveRefresh";
import { NotificationPrompt } from "@/components/NotificationPrompt";
import { SetupNotice } from "@/components/SetupNotice";
import { buttonClass } from "@/components/ui";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize, isAdmin } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ready = hasSupabaseEnv();
  const { supabase, profile } = ready ? await getSessionProfile() : { supabase: null, profile: null };

  // El admin no juega (RF-114): su app es Administración.
  if (isAdmin(profile)) redirect("/admin");

  // Avisos sin leer, para el contador de la campana.
  let unread = 0;
  if (supabase && profile?.is_active) {
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", profile.id).is("read_at", null);
    unread = count ?? 0;
  }

  // Una cuenta desactivada (RF-04) no ve nada más hasta que un admin la reactive.
  if (profile && !profile.is_active) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4 py-10">
        <UserX aria-hidden className="size-10 text-danger" />
        <h1 className="font-display text-3xl font-bold tracking-tight">Tu cuenta está desactivada</h1>
        <p className="text-mute">
          Un administrador la ha desactivado, así que no puedes reservar puestos ni reportar resultados.
          Si crees que es un error, pide a quien administra el grupo que la reactive.
        </p>
        <form action={signOut}>
          <button className={`${buttonClass("secondary")} w-full`}><LogOut aria-hidden className="size-4" /> Cerrar sesión</button>
        </form>
      </main>
    );
  }

  return (
    <>
      {profile && (
        <AppBar alias={profile.alias} avatarUrl={profile.avatar_url} unread={unread}
          canOrganize={canOrganize(profile)} />
      )}
      {profile && <LiveRefresh userId={profile.id} />}
      {/* pb deja sitio para la barra inferior más un FAB (56 px + margen) */}
      <main
        className="mx-auto max-w-xl px-4 pb-44"
        style={{ "--main-pt": "1.25rem", paddingTop: "var(--main-pt)" } as React.CSSProperties}
      >
        <AndroidAppBanner className="mb-4" />
        <AndroidUpdateBanner className="mb-4" />
        {ready ? children : <SetupNotice />}
      </main>
      {profile && <NotificationPrompt />}
      <BottomNav />
    </>
  );
}
