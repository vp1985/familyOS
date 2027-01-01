import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { DEFAULT_SERVINGS, dishKey, isQuick, parseDish } from "@/lib/dish-input";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { startOfWallDay, wallNow } from "@/lib/local-time";
import { requireOneChanged } from "@/lib/owned-record";
import { STARTER_SERVINGS, starterRecipes } from "@/lib/starter-recipes";

const recipesPath = "/app/meals/recipes";

/** Schnelle Gerichte zuerst, sonst nach dem Alphabet. */
export async function getDishes(familyId: string) {
  const dishes = await db.dish.findMany({ where: { familyId }, select: { id: true, name: true, nameKey: true, ingredients: true, note: true, servings: true, minutes: true } });
  return dishes.sort((a, b) => Number(isQuick(b)) - Number(isQuick(a)) || a.name.localeCompare(b.name, "de"));
}

/** Alle dürfen lesen, damit auch Kinder und Betreuung danach kochen können. */
export async function getRecipesPageData() {
  const context = await requireEverydayContext();
  const familyId = context.family.id;
  const [dishes, plans] = await Promise.all([
    db.dish.findMany({ where: { familyId }, orderBy: { name: "asc" } }),
    db.mealPlanEntry.groupBy({ by: ["dishName"], where: { familyId, plannedDate: { lte: startOfWallDay(wallNow()) } }, _max: { plannedDate: true } }),
  ]);
  const lastByKey = new Map<string, Date>();
  for (const { dishName, _max } of plans) {
    const key = dishKey(dishName);
    const known = lastByKey.get(key);
    if (_max.plannedDate && (!known || _max.plannedDate > known)) lastByKey.set(key, _max.plannedDate);
  }
  const known = new Set(dishes.map((dish) => dish.nameKey));
  return {
    context,
    dishes: dishes.sort((a, b) => a.name.localeCompare(b.name, "de")).map((dish) => ({ ...dish, lastPlanned: lastByKey.get(dish.nameKey) ?? null })),
    suggestions: context.canManage ? starterRecipes.filter((recipe) => !known.has(recipe.key)) : [],
  };
}

export async function getRecipe(dishId: string) {
  const context = await requireEverydayContext();
  const dish = await db.dish.findFirst({ where: { id: dishId, familyId: context.family.id } });
  return { context, dish };
}

export async function saveDish(formData: FormData, dishId?: string) {
  const context = await requireFamilyAdmin();
  const familyId = context.family.id;
  const data = parseDish({ ...Object.fromEntries(["name", "ingredients", "note", "servings", "minutes", "link", "steps", "thermomixSteps", "airfryerSteps"].map((key) => [key, formData.get(key)?.toString()])), categories: formData.getAll("categories") });
  const path = dishId ? `${recipesPath}/${dishId}` : recipesPath;
  if (!data) redirect(`${path}?error=invalid-dish`);
  let changed = { count: 1 };
  try {
    if (dishId) changed = await db.dish.updateMany({ where: { id: dishId, familyId }, data });
    else await db.dish.create({ data: { ...data, familyId, createdByUserId: context.user.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect(`${path}?error=dish-exists`);
    throw error;
  }
  requireOneChanged(changed, recipesPath);
}

/** Übernimmt ausgewählte Vorschläge. Was es schon gibt, bleibt unverändert. */
export async function addStarterRecipes(formData: FormData) {
  const context = await requireFamilyAdmin();
  const wanted = new Set(formData.getAll("recipe").map(String));
  const data = starterRecipes.filter((recipe) => wanted.has(recipe.key)).map(({ key, ...recipe }) => ({ ...recipe, nameKey: key, servings: STARTER_SERVINGS, familyId: context.family.id, createdByUserId: context.user.id }));
  if (data.length === 0) redirect(`${recipesPath}?error=no-recipe-chosen`);
  await db.dish.createMany({ data, skipDuplicates: true });
}

/** Merkt ein geplantes Essen. Gibt es das Gericht schon, bleibt es, wie es ist. */
export async function rememberMeal(mealPlanEntryId: string) {
  const context = await requireFamilyAdmin();
  const meal = await db.mealPlanEntry.findFirst({ where: { id: mealPlanEntryId, familyId: context.family.id }, select: { dishName: true, ingredients: true, note: true, servings: true } });
  if (!meal) redirect("/app/meals?error=not-found");
  const data = parseDish({ name: meal.dishName, ingredients: meal.ingredients ?? "", note: meal.note ?? "", servings: meal.servings ?? DEFAULT_SERVINGS });
  if (!data) redirect("/app/meals?error=invalid-dish");
  await db.dish.createMany({ data: [{ ...data, familyId: context.family.id, createdByUserId: context.user.id }], skipDuplicates: true });
}

export async function deleteDish(dishId: string) {
  const context = await requireFamilyAdmin();
  await db.dish.deleteMany({ where: { id: dishId, familyId: context.family.id } });
}
