import { BookOpen, GitFork, Upload } from "lucide-react";
import Link from "next/link";
import { buttonClass, linkClass } from "@/components/ui";

/**
 * En la pantalla del deck: a su dueño, publicar como receta o publicar sus cambios
 * (RF-86); a todos, de qué receta se copió (RF-89).
 */
export function RecipeBox({ deckId, editable, recipe, forkedFrom }: {
  deckId: string;
  editable: boolean;
  recipe: { id: string; version: number; unpublished_at: string | null } | null;
  forkedFrom: { id: string; title: string; version: number } | null;
}) {
  if (!forkedFrom && !(editable || recipe)) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
      {forkedFrom && (
        <p className="flex items-start gap-2 text-sm">
          <GitFork aria-hidden className="mt-0.5 size-4 shrink-0 text-mute" />
          <span>
            Copiado de la receta{" "}
            <Link href={`/recetas/${forkedFrom.id}?v=${forkedFrom.version}`} className="font-semibold text-brand underline underline-offset-2">«{forkedFrom.title}»</Link>{" "}
            (v{forkedFrom.version})
          </span>
        </p>
      )}
      {recipe ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="flex items-center gap-2 text-sm">
            <BookOpen aria-hidden className="size-4 shrink-0 text-brand" />
            {recipe.unpublished_at ? `Receta despublicada (v${recipe.version})` : `Publicada como receta (v${recipe.version})`}
          </p>
          <div className="flex flex-wrap gap-x-4">
            <Link href={`/recetas/${recipe.id}`} className={linkClass}>Ver receta</Link>
            {editable && <Link href={`/decks/${deckId}/publicar`} className={linkClass}><Upload aria-hidden className="size-4" /> Publicar cambios</Link>}
          </div>
        </div>
      ) : editable && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-mute">Comparte este deck con su guía para que otros jugadores lo copien.</p>
          <Link href={`/decks/${deckId}/publicar`} className={`${buttonClass("secondary")} self-start`}>
            <BookOpen aria-hidden className="size-4" /> Publicar como receta
          </Link>
        </div>
      )}
    </div>
  );
}
