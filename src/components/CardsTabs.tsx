import { TabBar } from "@/components/TabBar";

export type CardsTab = "buscar" | "tengo" | "busco" | "cambios";

/** Pestañas de la sección Cartas: el buscador y la carpeta (RF-47, RF-99, RF-100). */
export function CardsTabs({ active, counts, className }: { active: CardsTab; counts?: { have: number; want: number; matches: number }; className?: string }) {
  const hint = (n?: number) => (n ? String(n) : undefined);
  return (
    <TabBar label="Cartas" flush className={className} active={active} tabs={[
      { key: "buscar", label: "Buscar", href: "/cartas" },
      { key: "tengo", label: "Tengo", href: "/cartas/carpeta", hint: hint(counts?.have) },
      { key: "busco", label: "Busco", href: "/cartas/carpeta?ver=busco", hint: hint(counts?.want) },
      { key: "cambios", label: "Cambios", href: "/cartas/carpeta?ver=cambios", hint: hint(counts?.matches) },
    ]} />
  );
}
