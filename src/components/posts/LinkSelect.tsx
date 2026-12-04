"use client";

import { inputClass } from "@/components/ui";

export interface LinkOptions {
  tournaments: { id: string; name: string }[];
  recipes: { id: string; title: string }[];
}

/** Valor del desplegable: "" (sin vínculo), "t:<id>" (torneo) o "r:<id>" (receta). */
export const parseLink = (v: string) => ({
  tournamentId: v.startsWith("t:") ? v.slice(2) : null,
  recipeId: v.startsWith("r:") ? v.slice(2) : null,
});

/** Vincular la publicación a un torneo en el que jugaste o a una receta tuya (RF-119). */
export function LinkSelect({ options, value, onChange, disabled }: {
  options: LinkOptions; value: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  if (!options.tournaments.length && !options.recipes.length && !value) return null;
  return (
    <label className="text-sm font-medium">
      Vincular a un torneo o receta <span className="font-normal text-mute">(opcional)</span>
      <select className={inputClass} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sin vincular</option>
        {options.tournaments.length > 0 && (
          <optgroup label="Torneos en los que jugaste">
            {options.tournaments.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.name}</option>)}
          </optgroup>
        )}
        {options.recipes.length > 0 && (
          <optgroup label="Tus recetas">
            {options.recipes.map((r) => <option key={r.id} value={`r:${r.id}`}>{r.title}</option>)}
          </optgroup>
        )}
      </select>
      <span className="mt-1 block text-xs font-normal text-mute">Sale como enlace bajo las fotos.</span>
    </label>
  );
}
