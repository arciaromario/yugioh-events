import { AuthShell } from "@/components/AuthShell";
import { RecoverForm } from "./RecoverForm";

/** Password recovery (RF-03): request the link by email. */
export default function RecuperarPage() {
  return (
    <AuthShell title="Recupera tu cuenta" intro="Escribe tu email y te enviaremos un enlace para elegir una contraseña nueva.">
      <RecoverForm />
    </AuthShell>
  );
}
