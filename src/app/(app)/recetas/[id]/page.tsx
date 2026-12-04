import { Copy, Pencil, Tag } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { LegalityPanel } from "@/components/DeckSummaryCard";
import { RecordLine } from "@/components/RecordLine";
import { YdkExport } from "@/components/YdkExport";
import { buttonClass, linkClass } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import type { Legality } from "@/lib/decks";
import { loadDeckLimit } from "@/lib/decks";
import { diffVersions } from "@/lib/domain/recipes";
import { loadCardsById, loadRecipe, loadRecipeCards } from "@/lib/recipes";
import type { WLD } from "@/lib/social";
import { loadRecipeMissing } from "@/lib/collection";
import { getSessionProfile } from "@/lib/supabase/server";
import { setRecipePublished } from "../actions";
import { CopyRecipe, RecipeToggles } from "./RecipeClient";
import { Guide, RecipeCards, RecipeCover, RecipeStats, VersionHistory } from "./RecipeParts";
import { RecipeMissing } from "./RecipeMissing";
import { RecipeComments, type RecipeComment } from "./RecipeComments";

/**
 * Una receta (RF-86 a RF-90, RF-92): guía, cartas, estadísticas, versiones y las
 * acciones para copiarla, votarla o guardarla, y sus comentarios (RF-91). `?v=N` muestra una versión anterior.
 */
export default async function RecipePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const [{ id }, { v }] = await Promise.all([params, searchParams]);
  const { supabase, user, profile } = await getSessionProfile();
  const recipe = await loadRecipe(supabase, id);
  if (!recipe) notFound();

  const asked = v && /^\d{1,4}$/.test(v) ? Number(v) : recipe.version;
  const viewing = recipe.versions.some((x) => x.version === asked) ? asked : recipe.version;
  const isCurrent = viewing === recipe.version;
  const mine = recipe.author_id === user?.id;

  const [cardsBy, oldLegality, myDecks, record, toBuild, deckLimit, comments] = await Promise.all([
    loadRecipeCards(supabase, recipe.id, viewing > 1 ? [viewing, viewing - 1] : [viewing]),
    isCurrent ? null : supabase.rpc("recipe_legality", { p_recipe: recipe.id, p_version: viewing }).then(({ data }) => data as Legality | null),
    user ? supabase.from("decks").select("id, name").eq("owner_id", user.id).order("updated_at", { ascending: false }).then(({ data }) => data ?? []) : [],
    supabase.rpc("recipe_record", { p_recipe: recipe.id }).then(({ data }) => data as (WLD & { decks: number }) | null),
    // Qué me falta según mi carpeta (RF-100): solo de la versión actual; un admin no juega.
    user && isCurrent && profile?.role !== "admin" ? loadRecipeMissing(supabase, recipe.id) : [],
    loadDeckLimit(supabase),
    supabase.from("recipe_comments")
      .select("id, body, created_at, author:profiles!recipe_comments_author_id_fkey(id, alias, avatar_url)")
      .eq("recipe_id", recipe.id).order("created_at").limit(300)
      .then(({ data }) => (data ?? []) as unknown as RecipeComment[]),
  ]);
  const entries = cardsBy.get(viewing) ?? [];
  const prev = viewing > 1 ? cardsBy.get(viewing - 1) ?? [] : null;
  const changes = prev ? diffVersions(prev, entries) : null;
  const known = new Map([...(prev ?? []), ...entries].map((e) => [e.card_id, e.card]));
  const missing = (changes ?? []).map((c) => c.card_id).filter((cid) => !known.has(cid));
  const cards = missing.length ? new Map([...known, ...(await loadCardsById(supabase, missing))]) : known;
  const legality = oldLegality ?? recipe.legality;

  return (
    <div className="flex flex-col gap-5">
      <RecipeCover title={recipe.title} imageId={recipe.cover_image_id} author={recipe.author_alias} />

      <div className="flex flex-col gap-2">
        <p className="text-sm text-mute">
          {recipe.archetype && <><span className="font-semibold text-ink">{recipe.archetype}</span> · </>}
          v{recipe.version} · actualizada el {formatDate(recipe.updated_at)}
          {" · "}<span className="inline-flex items-center gap-1 tabular-nums"><Copy aria-hidden className="size-3.5" /> {recipe.copies} {recipe.copies === 1 ? "copia" : "copias"}</span>
        </p>
        {recipe.tags.length > 0 && (
          <ul aria-label="Etiquetas" className="flex flex-wrap gap-1.5">
            {recipe.tags.map((t) => (
              <li key={t}>
                <Link href={`/recetas?etiqueta=${encodeURIComponent(t)}`} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-semibold text-brand hover:border-brand">
                  <Tag aria-hidden className="size-3" /> {t}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <RecipeToggles recipeId={recipe.id} likes={recipe.likes} liked={recipe.liked} favorite={recipe.favorite} canLike={!mine && !recipe.unpublished_at} />
      </div>

      {recipe.unpublished_at && (
        <p className="rounded-xl border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
          Despublicada: solo tú la ves. Los jugadores que la copiaron conservan su deck.
        </p>
      )}

      {mine && (
        <div className="flex flex-wrap gap-2">
          {recipe.deck_id && (
            <Link href={`/decks/${recipe.deck_id}/publicar`} className={buttonClass("secondary")}>
              <Pencil aria-hidden className="size-4" /> Editar y publicar cambios
            </Link>
          )}
          <ActionButton
            label={recipe.unpublished_at ? "Volver a publicar" : "Despublicar"}
            icon={recipe.unpublished_at ? "eye" : "eyeOff"}
            action={setRecipePublished.bind(null, recipe.id, Boolean(recipe.unpublished_at))}
            confirm={recipe.unpublished_at ? undefined : { text: "Dejará de verse en el explorador. Podrás volver a publicarla cuando quieras.", cta: "Despublicar" }}
          />
          {!recipe.deck_id && <p className="w-full text-sm text-mute">Borraste el deck de esta receta, así que ya no puedes publicar versiones nuevas.</p>}
        </div>
      )}

      {!isCurrent && (
        <p className="rounded-xl border border-line bg-card px-3 py-2 text-sm">
          Estás viendo la versión {viewing}. <Link href={`/recetas/${recipe.id}`} className="font-semibold text-brand underline underline-offset-2">Ver la actual (v{recipe.version})</Link>
        </p>
      )}

      <RecordLine
        record={record}
        extra={record && record.decks > 1 ? `entre ${record.decks} decks` : undefined}
        empty="Aún sin partidas registradas con esta receta ni con sus copias."
      />

      <LegalityPanel legality={legality} />

      {toBuild.length > 0 && (
        <RecipeMissing
          recipeId={recipe.id}
          rows={toBuild}
          cards={cards}
        />
      )}

      {recipe.guide && <Guide text={recipe.guide} />}

      <RecipeCards entries={entries} />

      <RecipeStats entries={entries} />

      {recipe.versions.length > 1 && (
        <VersionHistory recipeId={recipe.id} versions={recipe.versions} viewing={viewing} current={recipe.version} changes={changes} cards={cards} />
      )}

      <section aria-labelledby="sec-ydk" className="flex flex-col gap-3 border-t border-line pt-5">
        <h2 id="sec-ydk" className="font-display text-lg font-bold">Archivo .ydk</h2>
        <YdkExport name={recipe.title} entries={entries} />
      </section>

      <RecipeComments recipeId={recipe.id} comments={comments} viewerId={user?.id ?? null}
        canModerate={mine || profile?.role === "admin"} open={Boolean(user) && !recipe.unpublished_at} />

      <Link href={`/recetas?autor=${encodeURIComponent(recipe.author_alias)}`} className={linkClass}>
        Más recetas de {recipe.author_alias}
      </Link>

      {user && (!recipe.unpublished_at || mine) && (
        <CopyRecipe
          recipeId={recipe.id}
          version={viewing}
          full={deckLimit !== null && myDecks.length >= deckLimit}
          decks={myDecks}
          name={recipe.title}
          entries={entries.map(({ card_id, zone, quantity }) => ({ card_id, zone, quantity }))}
        />
      )}
    </div>
  );
}
