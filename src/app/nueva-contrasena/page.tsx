import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "./NewPasswordForm";

/** Segundo paso de la recuperación (RF-03): se llega con la sesión del enlace del correo. */
export default async function NuevaContrasenaPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?aviso=enlace-invalido");

  return (
    <AuthShell title="Elige una contraseña nueva" intro={<>Para la cuenta <b className="text-ink">{user.email}</b>.</>}>
      <NewPasswordForm />
    </AuthShell>
  );
}
