import { BellOff } from "lucide-react";
import { PushToggle } from "@/components/PushToggle";
import { Empty, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { getSessionProfile } from "@/lib/supabase/server";
import { AvisosList, type Notification } from "./AvisosList";

/** Avisos del usuario (RF-11). Al abrir la pantalla se marcan como leídos. */
export default async function AvisosPage() {
  const { supabase, user } = await getSessionProfile();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, tournament_id, title, body, url, created_at, read_at")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items: Notification[] = (data ?? []).map((n) => ({ ...n, when: formatDateTime(n.created_at) }));

  return (
    <>
      <PageHeader title="Avisos" />
      <PushToggle />
      {items.length === 0 ? (
        <Empty icon={BellOff} title="No tienes avisos">
          Aquí verás los retos a duelo, tus emparejamientos, los resultados que reporte tu rival y los cambios en tus torneos.
        </Empty>
      ) : (
        <AvisosList items={items} />
      )}
    </>
  );
}
