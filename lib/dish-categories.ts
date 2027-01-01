export const dishCategories = [
  { key: "pasta", label: "Nudeln" },
  { key: "soup", label: "Suppe & Eintopf" },
  { key: "oven", label: "Auflauf & Ofen" },
  { key: "meat", label: "Fleisch" },
  { key: "fish", label: "Fisch" },
  { key: "meatless", label: "Fleischlos" },
  { key: "salad", label: "Salat & Beilage" },
  { key: "sweet", label: "Süßes" },
  { key: "breakfast", label: "Frühstück" },
] as const;

export type DishCategory = (typeof dishCategories)[number]["key"];

/** Unbekannte und doppelte Angaben fallen weg, die Reihenfolge ist immer dieselbe. */
export const parseCategories = (values: readonly unknown[]): DishCategory[] => dishCategories.filter(({ key }) => values.includes(key)).map(({ key }) => key);

/** „Hähnchen“ und „hahnchen“ sollen dasselbe finden. */
const normalize = (text: string) => text.toLocaleLowerCase("de-DE").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");

/** Jedes Wort muss im Namen, in den Zutaten oder in einer Kategorie vorkommen. */
export function matchesDishSearch(dish: { name: string; ingredients: string | null; categories: string[] }, query: string): boolean {
  const labels = dishCategories.filter(({ key }) => dish.categories.includes(key)).map(({ label }) => label);
  const text = normalize([dish.name, dish.ingredients ?? "", ...labels].join("\n"));
  return normalize(query).split(/\s+/).every((word) => text.includes(word));
}
