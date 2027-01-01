import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export function RecipeLinkForm({ link }: { link?: string }) {
  return (
    <form action="/app/meals/recipes/import" className="grid gap-4">
      <FormField label="Link zum Rezept" name="link" inputMode="url" placeholder="https://…" defaultValue={link} maxLength={2000} required hint="Name, Zutaten, Zubereitung, Portionen und Dauer werden ausgefüllt, soweit die Seite sie mitliefert. Gespeichert wird erst, wenn du es bestätigst." />
      <Button type="submit" className="justify-self-start">Rezept lesen</Button>
    </form>
  );
}
