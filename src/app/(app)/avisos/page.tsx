import { BellOff } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { getSessionProfile } from "@/lib/supabase/server";
import { AvisosList, type Notification } from "./AvisosList";

/** Avisos del usuario (RF-11). Al abrir la pantalla se marcan como leídos. */
export default async function AvisosPage() {
  const { supabase, user } = await getSessionProfile();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, tournament_id, title, body, created_at, read_at")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items: Notification[] = (data ?? []).map((n) => ({ ...n, when: formatDateTime(n.created_at) }));

  return (
    <>
      <PageHeader title="Avisos" />
      {items.length === 0 ? (
        <Empty>
          <BellOff aria-hidden className="mx-auto mb-2 size-6" />
          No tienes avisos. Aquí te contaremos, por ejemplo, si se cancela un torneo en el que estás inscrito.
        </Empty>
      ) : (
        <AvisosList items={items} />
      )}
    </>
  );
}
