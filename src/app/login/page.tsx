import { AuthShell } from "@/components/AuthShell";
import { SetupNotice } from "@/components/SetupNotice";
import { Notice } from "@/components/ui";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { AuthForm } from "./AuthForm";

const MESSAGES: Record<string, { error?: string; ok?: string }> = {
  "enlace-invalido": { error: "El enlace ha caducado o ya se usó. Pide uno nuevo." },
  "contrasena-cambiada": { ok: "Contraseña actualizada. Ya puedes entrar con ella." },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const { aviso } = await searchParams;
  return (
    <AuthShell title="Entra al duelo" intro="Torneos, ranking Elo e historial de nuestro grupo.">
      {aviso && MESSAGES[aviso] && <div className="mb-4"><Notice state={MESSAGES[aviso]} /></div>}
      {hasSupabaseEnv() ? <AuthForm /> : <SetupNotice />}
    </AuthShell>
  );
}
