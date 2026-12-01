import { hasSupabaseEnv } from "@/lib/supabase/env";
import { SetupNotice } from "@/components/SetupNotice";
import { AuthForm } from "./AuthForm";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <div className="mb-8">
        <p className="font-display text-sm font-bold text-brand">YGO Events</p>
        <h1 className="font-display text-4xl font-bold tracking-tight">Entra al duelo</h1>
        <p className="mt-2 text-mute">Torneos, ranking Elo e historial de nuestro grupo.</p>
      </div>
      {hasSupabaseEnv() ? <AuthForm /> : <SetupNotice />}
    </main>
  );
}
