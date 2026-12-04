import { PageHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { Composer } from "./Composer";

/** Nueva publicación (RF-115, RF-116): de 1 a 10 fotos, pie de foto y comentarios sí o no. */
export default async function NuevaPublicacionPage() {
  const { user } = await getSessionProfile();
  return (
    <>
      <PageHeader title="Nueva publicación" />
      <Composer userId={user!.id} />
    </>
  );
}
