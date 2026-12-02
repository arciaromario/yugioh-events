import { LogOut, UserX } from "lucide-react";
import { signOut } from "@/app/actions";
import { AppBar } from "@/components/AppBar";
import { BottomNav } from "@/components/BottomNav";
import { SetupNotice } from "@/components/SetupNotice";
import { buttonClass } from "@/components/ui";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getSessionProfile } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ready = hasSupabaseEnv();
  const { profile } = ready ? await getSessionProfile() : { profile: null };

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
      {profile && <AppBar alias={profile.alias} avatarUrl={profile.avatar_url} />}
      {/* pb deja sitio para la barra inferior más un FAB (56 px + margen) */}
      <main
        className="mx-auto max-w-xl px-4 pb-44"
        style={{ "--main-pt": "1.25rem", paddingTop: "var(--main-pt)" } as React.CSSProperties}
      >
        {ready ? children : <SetupNotice />}
      </main>
      <BottomNav />
    </>
  );
}
