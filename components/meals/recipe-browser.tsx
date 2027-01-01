"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { RecipeBadges } from "@/components/meals/recipe-badges";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint } from "@/components/ui/page";
import { dishCategories, matchesDishSearch } from "@/lib/dish-categories";
import { isQuick } from "@/lib/dish-input";
import { isPopular, ratingSummary } from "@/lib/dish-ratings";
import { cn } from "@/lib/utils";

type Recipe = { id: string; name: string; ingredients: string | null; minutes: number | null; categories: string[]; steps: string | null; thermomixSteps: string | null; airfryerSteps: string | null; lastPlanned: string | null; ratings: { rating: number }[] };

const allFeatures = [
  { key: "beliebt", label: "😋 Beliebt", matches: (dish: Recipe) => isPopular(dish.ratings) },
  { key: "schnell", label: "⚡ Schnell", matches: (dish: Recipe) => isQuick(dish) },
  { key: "thermomix", label: "Thermomix", matches: (dish: Recipe) => Boolean(dish.thermomixSteps) },
  { key: "airfryer", label: "Airfryer", matches: (dish: Recipe) => Boolean(dish.airfryerSteps) },
];

export function RecipeBrowser({ dishes, disabledDevices }: { dishes: Recipe[]; disabledDevices: string[] }) {
  const features = allFeatures.filter(({ key }) => !disabledDevices.includes(key));
  const params = useSearchParams();
  const [filter, setFilter] = useState({ suche: params.get("suche") ?? "", kategorie: params.get("kategorie") ?? "", filter: params.get("filter") ?? "" });

  function change(next: Partial<typeof filter>) {
    const value = { ...filter, ...next };
    setFilter(value);
    // In der Adresse, damit die Auswahl nach „Zurück“ noch da ist.
    const query = new URLSearchParams(Object.entries(value).filter(([, text]) => text.trim())).toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const feature = features.find(({ key }) => key === filter.filter);
  const shown = dishes.filter((dish) => (!feature || feature.matches(dish)) && (!filter.kategorie || dish.categories.includes(filter.kategorie)) && matchesDishSearch(dish, filter.suche));
  const categories = dishCategories.filter(({ key }) => key === filter.kategorie || dishes.some((dish) => dish.categories.includes(key)));

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <FormField label="Suche" type="search" placeholder="Name oder Zutat, z. B. Kartoffeln" value={filter.suche} onChange={(event) => change({ suche: event.target.value })} />
        <SelectField label="Kategorie" value={filter.kategorie} onChange={(event) => change({ kategorie: event.target.value })}>
          <option value="">Alle Kategorien</option>
          {categories.map(({ key, label }) => <option key={key} value={key}>{label} ({dishes.filter((dish) => dish.categories.includes(key)).length})</option>)}
        </SelectField>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {features.map(({ key, label, matches }) => (
          <button key={key} type="button" aria-pressed={key === feature?.key} onClick={() => change({ filter: key === feature?.key ? "" : key })} className={cn("min-h-9 cursor-pointer rounded-xl px-3 text-sm font-semibold ring-1", key === feature?.key ? "bg-slate-950 text-white ring-slate-950" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-100")}>{label} ({dishes.filter(matches).length})</button>
        ))}
        <span role="status" className="ml-auto text-sm text-slate-600">{shown.length} von {dishes.length}</span>
      </div>
      {shown.length === 0 ? (
        <Hint>Kein Rezept gefunden. <button type="button" onClick={() => change({ suche: "", kategorie: "", filter: "" })} className="cursor-pointer font-semibold text-emerald-700 hover:underline">Alle anzeigen</button></Hint>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((dish) => (
          <li key={dish.id} className="min-w-0">
            <Link href={`/app/meals/recipes/${dish.id}`} prefetch={false} className="grid h-full content-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-400">
              <strong className="break-words text-slate-950">{dish.name}</strong>
              <span className="flex flex-wrap gap-1.5"><RecipeBadges dish={dish} disabledDevices={disabledDevices} /></span>
              {dish.ratings.length > 0 ? <span className="text-sm text-slate-700">{ratingSummary(dish.ratings)}</span> : null}
              {dish.lastPlanned ? <span className="text-xs text-slate-600">zuletzt {dish.lastPlanned}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
