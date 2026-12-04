import { TournamentScreen } from "@/app/(app)/torneos/[id]/TournamentScreen";

/**
 * Un torneo visto desde Administración: la misma página que ven los jugadores, con la
 * gestión, para que el admin lo arregle sin salir de su panel (RF-74, RF-114).
 */
export default async function AdminTorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  return <TournamentScreen id={id} tabParam={tab} base="/admin/torneos" />;
}
