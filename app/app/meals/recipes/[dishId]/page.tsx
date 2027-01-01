import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDishAction, updateDishAction } from "@/app/app/meals/actions";
import { RecipeCooker } from "@/components/meals/recipe-cooker";
import { RecipeRatings } from "@/components/meals/recipe-ratings";
import { RecipeForm } from "@/components/meals/recipe-form";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { PageHeader } from "@/components/ui/page";
import { MAX_SERVINGS, parseServings, recipeDevices, recipeOptions, scaleIngredients, textLines } from "@/lib/dish-input";
import { getRecipe } from "@/lib/dishes";
import { cn } from "@/lib/utils";

export default async function RecipePage({ params, searchParams }: { params: Promise<{ dishId: string }>; searchParams: Promise<{ portionen?: string; geraet?: string }> }) {
  const [{ dishId }, query] = await Promise.all([params, searchParams]);
  const { context, dish, members } = await getRecipe(dishId);
  if (!dish) notFound();

  const servings = parseServings(query.portionen) ?? dish.servings;
  const { usable, missing } = recipeOptions(dish, context.family.disabledDevices);
  const devices = usable.length > 0 ? usable : [recipeDevices[0]];
  const device = devices.find(({ key }) => key === query.geraet) ?? devices[0];
  const href = (portions: number, key: string = device.key) => `/app/meals/recipes/${dish.id}?portionen=${portions}&geraet=${key}`;
  const ingredients = textLines(scaleIngredients(dish.ingredients ?? "", dish.servings, servings));

  return (
    <div className="space-y-5">
      <PageHeader
        title={dish.name}
        description={<Link href="/app/meals/recipes" className="font-semibold text-emerald-700 hover:underline">← Alle Rezepte</Link>}
        actions={context.canManage ? (
          <Drawer label="Bearbeiten" title="Rezept bearbeiten" variant="secondary">
            <RecipeForm recipe={dish} action={updateDishAction.bind(null, dish.id)} />
            <form action={deleteDishAction.bind(null, dish.id)} className="mt-3"><ConfirmButton question={`„${dish.name}“ entfernen? Geplante Essen bleiben.`}>Rezept entfernen</ConfirmButton></form>
          </Drawer>
        ) : null}
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Portionen" className="flex items-center gap-2">
          {servings > 1 ? <Button asChild size="sm" variant="secondary"><Link href={href(servings - 1)} prefetch={false} replace scroll={false} aria-label="Eine Portion weniger">−</Link></Button> : null}
          <span className="font-semibold">{servings === 1 ? "1 Portion" : `${servings} Portionen`}</span>
          {servings < MAX_SERVINGS ? <Button asChild size="sm" variant="secondary"><Link href={href(servings + 1)} prefetch={false} replace scroll={false} aria-label="Eine Portion mehr">+</Link></Button> : null}
        </div>
        {dish.minutes ? <span className="text-sm text-slate-700">🕒 {dish.minutes} Minuten</span> : null}
        {dish.link ? <a href={dish.link} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-emerald-700 hover:underline">Rezept-Link öffnen ↗</a> : null}
      </div>
      {devices.length > 1 ? (
        <nav aria-label="Gerät" className="flex flex-wrap gap-2">
          {devices.map(({ key, label }) => <Link key={key} href={href(servings, key)} prefetch={false} replace scroll={false} aria-current={key === device.key ? "page" : undefined} className={cn("grid min-h-11 place-items-center rounded-xl px-4 text-sm font-semibold ring-1", key === device.key ? "bg-slate-950 text-white ring-slate-950" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-100")}>{label}</Link>)}
        </nav>
      ) : null}
      {dish.note ? <p className="rounded-2xl bg-white p-3 text-sm break-words whitespace-pre-line text-slate-700 ring-1 ring-slate-200">{dish.note}</p> : null}
      <RecipeCooker key={`${device.key}-${servings}`} ingredients={ingredients} steps={textLines(dish[device.field])}>
        {missing.length > 0 ? <p className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">Dieses Rezept hat nur eine Anleitung für {missing.map(({ label }) => label).join(" und ")}. {missing.length > 1 ? "Beide Geräte sind" : "Das Gerät ist"} gerade ausgeschaltet.</p> : null}
        {servings !== dish.servings ? <p className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">Die Zutaten sind umgerechnet. Zeiten gelten weiter für {dish.servings} Portionen.{device.key === "thermomix" ? " Achte auf die Höchstmarke im Mixtopf und koche große Mengen in zwei Durchgängen." : device.key === "airfryer" ? " Gare große Mengen in mehreren Durchgängen, damit nichts übereinanderliegt." : ""}</p> : null}
        {device.key === "thermomix" ? <p className="mb-3 text-sm text-slate-600">Angaben für TM5, TM6 und TM7. Der TM31 erreicht keine 120 °C, dort stattdessen Varoma wählen.</p> : null}
        {device.key === "airfryer" ? <p className="mb-3 text-sm text-slate-600">Zeiten sind Richtwerte, jedes Gerät gart etwas anders.</p> : null}
      </RecipeCooker>
      <RecipeRatings dishId={dish.id} members={members} canManage={context.canManage} />
    </div>
  );
}
