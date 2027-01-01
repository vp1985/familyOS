import { Badge } from "@/components/ui/page";
import { dishCategories } from "@/lib/dish-categories";
import { isQuick, recipeOptions } from "@/lib/dish-input";

export function RecipeBadges({ dish, disabledDevices }: { dish: { minutes: number | null; categories: readonly string[]; steps?: string | null; thermomixSteps?: string | null; airfryerSteps?: string | null }; disabledDevices: readonly string[] }) {
  const { usable, missing } = recipeOptions(dish, disabledDevices);
  return (
    <>
      {dish.minutes ? <Badge tone={isQuick(dish) ? "green" : "slate"}>{isQuick(dish) ? "⚡ " : ""}{dish.minutes} Min.</Badge> : null}
      {usable.map(({ key, label }) => key === "standard" ? null : <Badge key={key}>{label}</Badge>)}
      {missing.map(({ key, label }) => <Badge key={key} tone="red">nur {label}, aus</Badge>)}
      {dishCategories.map(({ key, label }) => dish.categories.includes(key) ? <Badge key={key} tone="amber">{label}</Badge> : null)}
    </>
  );
}
