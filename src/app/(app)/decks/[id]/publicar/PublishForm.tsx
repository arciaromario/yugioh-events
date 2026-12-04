"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/app/actions";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { MAX_TAGS, RECIPE_TAGS, type RecipeTag } from "@/lib/domain/recipes";

/** Título, guía, arquetipo y etiquetas de la receta (RF-86). */
export function PublishForm({ action, initial, cta }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  initial: { title: string; guide: string; archetype: string; tags: RecipeTag[] };
  cta: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  const [tags, setTags] = useState<RecipeTag[]>(initial.tags);
  const toggle = (t: RecipeTag) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  return (
    <form onSubmit={keepValues(run)} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Título
        <input name="title" required minLength={3} maxLength={60} defaultValue={initial.title} autoComplete="off" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Arquetipo o estrategia
        <input name="archetype" required maxLength={60} defaultValue={initial.archetype} placeholder="Por ejemplo, Mago Oscuro o Burn" autoComplete="off" className={inputClass} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">
          Etiquetas <span className="font-normal text-mute">(hasta {MAX_TAGS})</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {RECIPE_TAGS.map((t) => {
            const on = tags.includes(t);
            const blocked = !on && tags.length >= MAX_TAGS;
            return (
              <label key={t} className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand ${
                on ? "border-brand-solid bg-brand-solid text-on-brand" : "border-line bg-bg text-ink hover:border-brand"
              } ${blocked ? "cursor-not-allowed opacity-50" : ""}`}>
                <input type="checkbox" name="tags" value={t} checked={on} disabled={blocked} onChange={() => toggle(t)} className="sr-only" />
                {t}
              </label>
            );
          })}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        <span>Guía <span className="font-normal text-mute">(opcional)</span></span>
        <textarea
          name="guide"
          maxLength={4000}
          rows={10}
          defaultValue={initial.guide}
          aria-describedby="guide-hint"
          placeholder={"## Cómo se juega\nInvoca de forma normal a…\n\n## Combo principal\n- Paso 1\n- Paso 2"}
          className={`${inputClass} py-2`}
        />
        <span id="guide-hint" className="font-normal text-mute">
          Formato: «## » al empezar una línea para un título, «- » para una lista, **negrita** y *cursiva*. Deja una línea en blanco entre párrafos.
        </span>
      </label>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Publicando…" : cta}</button>
    </form>
  );
}
