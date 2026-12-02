import { notFound } from "next/navigation";
import Image from "next/image";
import { ExternalLink, Image as LucideImage, Maximize2, Plus } from "lucide-react";
import { getCardById } from "@/app/actions";
import { buttonClass, linkClass, Card, Empty } from "@/components/ui";

type CardStat = {
  label: string;
  value: string | number;
  unit?: string;
  color?: string;
};

export default async function CartaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getCardById(id);
  if (!card) return notFound();

  // Atributo con color asociado
  const ATTRIBUTE_COLORS: Record<string, string> = {
    dark: "text-mute",
    earth: "text-[#5a3a00]",
    fire: "text-[#b3261e]",
    light: "text-[#1d3fbf]",
    water: "text-[#2563eb]",
    wind: "text-[#3b82f6]",
    divine: "text-[#7a5c00]",
  };

  const ATTRIBUTE_LABELS: Record<string, string> = {
    dark: "OSCURIDAD",
    earth: "TIERRA",
    fire: "FUEGO",
    light: "LUZ",
    water: "AGUA",
    wind: "VIENTO",
    divine: "DIVINA",
  };

  // Construir estadísticas mostrables
  const stats: CardStat[] = [];
  if (card.card_type === "monster") {
    if (card.level != null) stats.push({ label: "Nivel", value: card.level, unit: "★" });
    if (card.rank != null) stats.push({ label: "Rango", value: card.rank, unit: "✦" });
    if (card.link_rating != null) stats.push({ label: "Enlace", value: card.link_rating, unit: "⎋" });
    if (card.atk != null) stats.push({ label: "ATK", value: card.atk });
    if (card.def != null) stats.push({ label: "DEF", value: card.def });
    if (card.race) stats.push({ label: "Raza", value: card.race });
    if (card.attribute) stats.push({ label: "Atributo", value: ATTRIBUTE_LABELS[card.attribute] ?? card.attribute, color: ATTRIBUTE_COLORS[card.attribute] });
  } else if (card.card_type === "spell" || card.card_type === "trap") {
    stats.push({ label: "Tipo de carta", value: card.card_type === "spell" ? "Mágica" : "Trampa" });
  }
  if (card.monster_type) stats.push({ label: "Tipo de monstruo", value: card.monster_type.charAt(0).toUpperCase() + card.monster_type.slice(1) });
  if (card.archetype) stats.push({ label: "Arquetipo", value: card.archetype });
  if (card.set_code) stats.push({ label: "Set", value: card.set_code });
  if (card.rarity) stats.push({ label: "Rareza", value: card.rarity });

  return (
    <div className="flex flex-col gap-4">
      {/* Imagen grande */}
      <div className="relative aspect-[2/3] rounded-xl border border-line bg-card overflow-hidden">
        {card.image_url ? (
          <Image
            src={card.image_url}
            alt={card.name}
            width={600}
            height={900}
            className="w-full h-full object-cover"
            sizes="(max-width: 640px) 100vw, 600px"
            priority
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-card text-mute">
            <LucideImage className="size-20 opacity-20" aria-hidden />
          </div>
        )}
        {card.image_url && (
          <a
            href={card.image_url}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute right-2 top-2 flex size-9 items-center justify-center rounded-full bg-bg/90 backdrop-blur text-ink hover:bg-brand text-on-brand"
            aria-label="Abrir imagen completa"
          >
            <Maximize2 className="size-5" />
          </a>
        )}
      </div>

      {/* Nombre y tipo */}
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold tracking-tight">{card.name}</h1>
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          <span
            className={`px-2.5 py-0.5 rounded-full border border-line bg-card ${card.card_type === "monster" ? "text-brand border-brand" : card.card_type === "spell" ? "text-[#5b5cff] border-[#5b5cff]" : "text-[#b3261e] border-[#b3261e]"}`}
          >
            {card.card_type === "monster" ? "Monstruo" : card.card_type === "spell" ? "Mágica" : "Trampa"}
          </span>
          {card.monster_type && (
            <span className="px-2.5 py-0.5 rounded-full border border-line bg-card text-mute">
              {card.monster_type.charAt(0).toUpperCase() + card.monster_type.slice(1)}
            </span>
          )}
          {card.attribute && (
            <span className={`px-2.5 py-0.5 rounded-full border border-line bg-card capitalize ${ATTRIBUTE_COLORS[card.attribute]}`}>
              {ATTRIBUTE_LABELS[card.attribute] ?? card.attribute}
            </span>
          )}
        </div>
      </header>

      {/* Estadísticas */}
      <Card className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3">
        {stats.map((stat, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-[10px] uppercase font-semibold text-mute tracking-wider">{stat.label}</span>
            <span className={`text-sm font-semibold ${stat.color ?? ""}`}>
              {stat.value}{stat.unit ? ` ${stat.unit}` : ""}
            </span>
          </div>
        ))}
        {stats.length === 0 && (
          <div className="col-span-full flex items-center justify-center py-8 text-mute">
            <Empty>
              Esta carta no tiene estadísticas mostrables.
            </Empty>
          </div>
        )}
      </Card>

      {/* Texto de la carta */}
      {card.description && (
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-mute uppercase tracking-wider mb-2">Texto de la carta</h2>
          <p className="text-base leading-relaxed whitespace-pre-wrap">{card.description}</p>
        </Card>
      )}

      {/* Acciones */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          className={`${buttonClass("primary")} w-full sm:w-auto flex items-center justify-center gap-2`}
        >
          <Plus className="size-4" /> Añadir a mi deck
        </button>
        <a
          href={`https://db.ygoprodeck.com/card/${card.name.replace(/\s/g, "_")}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${linkClass} w-full sm:w-auto justify-center sm:justify-start`}
          aria-label="Ver en YGOPRODeck"
        >
          <ExternalLink className="size-4" aria-hidden /> Ver en YGOPRODeck
        </a>
      </div>
    </div>
  );
}