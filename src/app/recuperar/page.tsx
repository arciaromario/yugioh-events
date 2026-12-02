import { AuthShell } from "@/components/AuthShell";
import { RecoverForm } from "./RecoverForm";

/** Recuperar contraseña (RF-03): pedir el enlace por email. */
export default function RecuperarPage() {
  return (
    <AuthShell title="Recupera tu cuenta" intro="Escribe tu email y te enviaremos un enlace para elegir una contraseña nueva.">
      <RecoverForm />
    </AuthShell>
  );
}
