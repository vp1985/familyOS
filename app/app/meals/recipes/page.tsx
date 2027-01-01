import Link from "next/link";
import { addStarterRecipesAction, createDishAction, saveKitchenDevicesAction } from "@/app/app/meals/actions";
import { RecipeBadges } from "@/components/meals/recipe-badges";
import { RecipeBrowser } from "@/components/meals/recipe-browser";
import { RecipeForm } from "@/components/meals/recipe-form";
import { RecipeLinkForm } from "@/components/meals/recipe-link-form";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Hint, PageHeader } from "@/components/ui/page";
import { kitchenDevices, textLines } from "@/lib/dish-input";
import { getRecipesPageData } from "@/lib/dishes";
import { formatWallDate } from "@/lib/local-time";

export default async function RecipesPage() {
  const { context, dishes, suggestions } = await getRecipesPageData();
  const { disabledDevices } = context.family;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rezepte"
        description={<Link href="/app/meals" className="font-semibold text-emerald-700 hover:underline">← Zum Essensplan</Link>}
        actions={context.canManage ? (
          <>
            <Drawer label="Neues Rezept" title="Neues Rezept"><RecipeForm action={createDishAction} /></Drawer>
            <Drawer label="Aus Link" title="Rezept aus Link" variant="secondary"><RecipeLinkForm /></Drawer>
            {suggestions.length > 0 ? (
              <Drawer label={`Vorschläge (${suggestions.length})`} title="Vorschläge übernehmen" variant="secondary">
                <form action={addStarterRecipesAction} className="grid gap-3">
                  <p className="text-sm text-slate-600">Wähle aus, was ihr wirklich esst. Danach könnt ihr jedes Rezept ändern.</p>
                  {suggestions.map((recipe) => (
                    <div key={recipe.key} className="rounded-2xl bg-slate-50 p-3 text-sm">
                      <label className="flex min-h-9 cursor-pointer items-center gap-3 font-semibold">
                        <input type="checkbox" name="recipe" value={recipe.key} className="size-5 shrink-0 accent-emerald-600" />
                        <span className="min-w-0 flex-1 break-words">{recipe.name}</span>
                      </label>
                      <div className="mb-2 ml-8 flex flex-wrap gap-1.5"><RecipeBadges dish={recipe} disabledDevices={disabledDevices} /></div>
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
            <Drawer label="Geräte" title="Küchengeräte" variant="secondary">
              <form action={saveKitchenDevicesAction} className="grid gap-3">
                <p className="text-sm text-slate-600">Ist ein Gerät kaputt oder verliehen, schalte es aus. Seine Anleitungen werden dann ausgeblendet, bleiben aber gespeichert.</p>
                {kitchenDevices.map(({ key, label }) => (
                  <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-slate-50 px-3 font-semibold">
                    <input type="checkbox" name="device" value={key} defaultChecked={!disabledDevices.includes(key)} className="size-5 accent-emerald-600" />{label}
                  </label>
                ))}
                <Button type="submit" className="justify-self-start">Speichern</Button>
              </form>
            </Drawer>
          </>
        ) : null}
      />
      {dishes.length === 0 ? <Hint>{context.canManage ? "Noch keine Rezepte. Übernimm ein paar Vorschläge oder lege ein eigenes an." : "Noch keine Rezepte."}</Hint> : (
        <RecipeBrowser disabledDevices={disabledDevices} dishes={dishes.map(({ id, name, ingredients, minutes, categories, steps, thermomixSteps, airfryerSteps, lastPlanned, ratings }) => ({ id, name, ingredients, minutes, categories, steps, thermomixSteps, airfryerSteps, ratings, lastPlanned: lastPlanned && formatWallDate(lastPlanned) }))} />
      )}
    </div>
  );
}
