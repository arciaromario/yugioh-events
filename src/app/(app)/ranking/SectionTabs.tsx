import { TabBar } from "@/components/TabBar";

/** Pestañas de la sección: Ranking (competir) y Jugadores (la comunidad). */
export function SectionTabs({ active }: { active: "ranking" | "jugadores" }) {
  return (
    <TabBar flush label="Ranking y jugadores" active={active} tabs={[
      { key: "ranking", label: "Ranking", href: "/ranking" },
      { key: "jugadores", label: "Jugadores", href: "/jugadores" },
    ]} />
  );
}
