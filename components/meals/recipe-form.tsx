import { Button } from "@/components/ui/button";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { DEFAULT_SERVINGS, MAX_SERVINGS } from "@/lib/dish-input";

type Recipe = { name: string; servings: number; minutes: number | null; link: string | null; ingredients: string | null; note: string | null; steps: string | null; thermomixSteps: string | null; airfryerSteps: string | null };

export function RecipeForm({ recipe, action }: { recipe?: Recipe; action: (formData: FormData) => Promise<void> }) {
  return (
    <form action={action} className="grid gap-4">
      <FormField label="Gericht" name="name" placeholder="z. B. Nudeln mit Tomatensoße" defaultValue={recipe?.name} minLength={2} maxLength={120} required />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Portionen" name="servings" type="number" min={1} max={MAX_SERVINGS} defaultValue={recipe?.servings ?? DEFAULT_SERVINGS} required />
        <FormField label="Minuten (optional)" name="minutes" type="number" min={1} max={1440} defaultValue={recipe?.minutes ?? ""} hint="Bis 30 gilt als schnell ⚡" />
      </div>
      <TextareaField label="Zutaten (optional)" name="ingredients" hint="Eine pro Zeile, Menge zuerst. Nur so lässt sie sich umrechnen." placeholder={"500 g Nudeln\n1 Dose Tomaten"} rows={6} maxLength={2000} defaultValue={recipe?.ingredients ?? undefined} />
      <TextareaField label="Zubereitung (optional)" name="steps" hint="Ein Schritt pro Zeile, am besten ohne Mengen." rows={6} maxLength={6000} defaultValue={recipe?.steps ?? undefined} />
      <TextareaField label="Zubereitung im Thermomix (optional)" name="thermomixSteps" placeholder="Zwiebel 5 Sek./Stufe 5 zerkleinern." rows={4} maxLength={6000} defaultValue={recipe?.thermomixSteps ?? undefined} />
      <TextareaField label="Zubereitung im Airfryer (optional)" name="airfryerSteps" placeholder="Bei 180 °C 12 Minuten garen, einmal wenden." rows={4} maxLength={6000} defaultValue={recipe?.airfryerSteps ?? undefined} />
      <FormField label="Link zum Rezept (optional)" name="link" type="url" placeholder="https://…" maxLength={500} defaultValue={recipe?.link ?? ""} />
      <TextareaField label="Notiz (optional)" name="note" maxLength={2000} defaultValue={recipe?.note ?? undefined} />
      <Button type="submit" className="justify-self-start">Speichern</Button>
    </form>
  );
}
