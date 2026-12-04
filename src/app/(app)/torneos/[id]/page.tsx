import { TournamentScreen } from "./TournamentScreen";

/** Un torneo en la app de jugadores; quien lo organiza lo gestiona aquí mismo. */
export default async function TorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  return <TournamentScreen id={id} tabParam={tab} base="/torneos" />;
}
