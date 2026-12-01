import { hasSupabaseEnv } from "@/lib/supabase/env";
import { SetupNotice } from "@/components/SetupNotice";
import { AuthForm } from "./AuthForm";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <div className="mb-8">
        <div className="mb-8 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="rounded-lg" />
          <span className="font-display text-lg font-bold">YGO Events</span>
        </div>
        <h1 className="font-display text-4xl font-bold tracking-tight">Entra al duelo</h1>
        <p className="mt-2 text-mute">Torneos, ranking Elo e historial de nuestro grupo.</p>
      </div>
      {hasSupabaseEnv() ? <AuthForm /> : <SetupNotice />}
    </main>
  );
}
