import Link from "next/link";
import { addStarterRecipesAction, createDishAction } from "@/app/app/meals/actions";
import { RecipeForm } from "@/components/meals/recipe-form";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Badge, Hint, PageHeader } from "@/components/ui/page";
import { isQuick, textLines } from "@/lib/dish-input";
import { getRecipesPageData } from "@/lib/dishes";
import { formatWallDate } from "@/lib/local-time";
import { cn } from "@/lib/utils";

type Filterable = { minutes: number | null; thermomixSteps?: string | null; airfryerSteps?: string | null };

const filters = [
  { key: "", label: "Alle", matches: () => true },
  { key: "schnell", label: "⚡ Schnell", matches: (dish: Filterable) => isQuick(dish) },
  { key: "thermomix", label: "Thermomix", matches: (dish: Filterable) => Boolean(dish.thermomixSteps) },
  { key: "airfryer", label: "Airfryer", matches: (dish: Filterable) => Boolean(dish.airfryerSteps) },
];

function RecipeBadges({ dish }: { dish: Filterable }) {
  return (
    <>
      {dish.minutes ? <Badge tone={isQuick(dish) ? "green" : "slate"}>{isQuick(dish) ? "⚡ " : ""}{dish.minutes} Min.</Badge> : null}
      {dish.thermomixSteps ? <Badge>Thermomix</Badge> : null}
      {dish.airfryerSteps ? <Badge>Airfryer</Badge> : null}
    </>
  );
}

export default async function RecipesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const [{ context, dishes, suggestions }, params] = await Promise.all([getRecipesPageData(), searchParams]);
  const filter = filters.find(({ key }) => key === params.filter) ?? filters[0];
  const shown = dishes.filter(filter.matches);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rezepte"
        description={<Link href="/app/meals" className="font-semibold text-emerald-700 hover:underline">← Zum Essensplan</Link>}
        actions={context.canManage ? (
          <>
            <Drawer label="Neues Rezept" title="Neues Rezept"><RecipeForm action={createDishAction} /></Drawer>
            {suggestions.length > 0 ? (
              <Drawer label={`Vorschläge (${suggestions.length})`} title="Vorschläge übernehmen" variant="secondary">
                <form action={addStarterRecipesAction} className="grid gap-3">
                  <p className="text-sm text-slate-600">Wähle aus, was ihr wirklich esst. Danach könnt ihr jedes Rezept ändern.</p>
                  {suggestions.map((recipe) => (
                    <div key={recipe.key} className="rounded-2xl bg-slate-50 p-3 text-sm">
                      <label className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                        <input type="checkbox" name="recipe" value={recipe.key} className="size-5 accent-emerald-600" />
                        <span className="min-w-0 flex-1 basis-40 break-words">{recipe.name}</span>
                        <RecipeBadges dish={recipe} />
                      </label>
                      <details className="ml-8 text-slate-600">
                        <summary className="cursor-pointer text-xs font-semibold">Zutaten ansehen</summary>
                        <p className="mt-1">{textLines(recipe.ingredients).join(", ")}</p>
                      </details>
                    </div>
                  ))}
                  <Button type="submit" className="sticky bottom-0">Ausgewählte übernehmen</Button>
                </form>
              </Drawer>
            ) : null}
          </>
        ) : null}
      />
      {dishes.length === 0 ? <Hint>{context.canManage ? "Noch keine Rezepte. Übernimm ein paar Vorschläge oder lege ein eigenes an." : "Noch keine Rezepte."}</Hint> : (
        <nav aria-label="Filter" className="flex flex-wrap gap-2">
          {filters.map(({ key, label, matches }) => (
            <Link key={key} href={key ? `/app/meals/recipes?filter=${key}` : "/app/meals/recipes"} prefetch={false} aria-current={key === filter.key ? "page" : undefined} className={cn("grid min-h-9 place-items-center rounded-xl px-3 text-sm font-semibold ring-1", key === filter.key ? "bg-slate-950 text-white ring-slate-950" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-100")}>{label} ({dishes.filter(matches).length})</Link>
          ))}
        </nav>
      )}
      {dishes.length > 0 && shown.length === 0 ? <Hint>Hier passt noch kein Rezept.</Hint> : null}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((dish) => (
          <li key={dish.id} className="min-w-0">
            <Link href={`/app/meals/recipes/${dish.id}`} prefetch={false} className="grid h-full content-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-400">
              <strong className="break-words text-slate-950">{dish.name}</strong>
              <span className="flex flex-wrap gap-1.5"><RecipeBadges dish={dish} /></span>
              {dish.lastPlanned ? <span className="text-xs text-slate-600">zuletzt {formatWallDate(dish.lastPlanned)}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
