import { Badge } from "@/components/ui/page";
import { dishCategories } from "@/lib/dish-categories";
import { isQuick } from "@/lib/dish-input";

export function RecipeBadges({ dish }: { dish: { minutes: number | null; categories: readonly string[]; thermomixSteps?: string | null; airfryerSteps?: string | null } }) {
  return (
    <>
      {dish.minutes ? <Badge tone={isQuick(dish) ? "green" : "slate"}>{isQuick(dish) ? "⚡ " : ""}{dish.minutes} Min.</Badge> : null}
      {dish.thermomixSteps ? <Badge>Thermomix</Badge> : null}
      {dish.airfryerSteps ? <Badge>Airfryer</Badge> : null}
      {dishCategories.map(({ key, label }) => dish.categories.includes(key) ? <Badge key={key} tone="amber">{label}</Badge> : null)}
    </>
  );
}
