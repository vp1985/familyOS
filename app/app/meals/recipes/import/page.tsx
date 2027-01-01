import Link from "next/link";
import { importDishAction } from "@/app/app/meals/actions";
import { RecipeForm } from "@/components/meals/recipe-form";
import { RecipeLinkForm } from "@/components/meals/recipe-link-form";
import { PageHeader, Panel } from "@/components/ui/page";
import { loadRecipeFromLink } from "@/lib/dishes";

export default async function RecipeImportPage({ searchParams }: { searchParams: Promise<{ link?: string | string[] }> }) {
  const { link: input } = await searchParams;
  const { link, recipe, notes } = await loadRecipeFromLink(typeof input === "string" ? input : undefined);

  return (
    <div className="space-y-5">
      <PageHeader title="Rezept aus Link" description={<Link href="/app/meals/recipes" className="font-semibold text-emerald-700 hover:underline">← Alle Rezepte</Link>} />
      {notes.length > 0 ? <div role="status" className="grid max-w-2xl gap-1 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">{notes.map((note) => <p key={note}>{note}</p>)}</div> : null}
      {link ? <Panel title="Prüfen und speichern" className="max-w-2xl"><RecipeForm key={link} recipe={recipe} action={importDishAction} /></Panel> : null}
      <Panel title={link ? "Anderer Link" : undefined} className="max-w-2xl"><RecipeLinkForm /></Panel>
    </div>
  );
}
