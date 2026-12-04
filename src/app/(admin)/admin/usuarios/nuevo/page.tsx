import { AreaHeader } from "@/components/ui";
import { InviteForm } from "./InviteForm";

/** Invitar usuario (RF-113): la persona recibe un correo y elige su contraseña. */
export default function InvitarUsuarioPage() {
  return (
    <div className="max-w-xl">
      <AreaHeader title="Invitar usuario">
        Le llegará un correo con un enlace para elegir su contraseña. Si le caduca el enlace antes de usarlo, reenvíale la invitación desde su ficha.
      </AreaHeader>
      <InviteForm />
    </div>
  );
}
