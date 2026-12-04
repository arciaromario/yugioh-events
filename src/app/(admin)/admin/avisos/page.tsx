import { BellOff } from "lucide-react";
import { AvisosList, type Notification } from "@/app/(app)/avisos/AvisosList";
import { AreaHeader, Empty } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { getSessionProfile } from "@/lib/supabase/server";

/** Avisos del admin (RF-11, RF-114): el admin no entra en la app de jugadores, así que los lee aquí. */
export default async function AdminAvisosPage() {
  const { supabase, user } = await getSessionProfile();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, tournament_id, title, body, url, created_at, read_at")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items: Notification[] = (data ?? []).map((n) => ({ ...n, when: formatDateTime(n.created_at) }));

  return (
    <div className="max-w-xl">
      <AreaHeader title="Avisos">Te avisamos de los duelos en disputa y de las versiones nuevas de la app.</AreaHeader>
      {items.length === 0 ? (
        <Empty icon={BellOff} title="No tienes avisos">Cuando alguien dispute un duelo, te llegará aquí.</Empty>
      ) : (
        <AvisosList items={items} />
      )}
    </div>
  );
}
