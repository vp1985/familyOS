import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { DEFAULT_SERVINGS, dishKey, isQuick, kitchenDevices, parseDish } from "@/lib/dish-input";
import { parseRating } from "@/lib/dish-ratings";
import { canRateForMember } from "@/lib/family-access-policy";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { startOfWallDay, wallNow } from "@/lib/local-time";
import { requireOneChanged } from "@/lib/owned-record";
import { parseRecipeLink, readRecipeFromHtml } from "@/lib/recipe-import";
import { fetchPublicText } from "@/lib/safe-fetch";
import { STARTER_SERVINGS, starterRecipes } from "@/lib/starter-recipes";

const recipesPath = "/app/meals/recipes";
const activeRatings = { where: { familyMember: { archivedAt: null } }, select: { familyMemberId: true, rating: true } };

/** Schnelle Gerichte zuerst, sonst nach dem Alphabet. */
export async function getDishes(familyId: string) {
  const dishes = await db.dish.findMany({ where: { familyId }, select: { id: true, name: true, nameKey: true, ingredients: true, note: true, servings: true, minutes: true, ratings: activeRatings } });
  return dishes.sort((a, b) => Number(isQuick(b)) - Number(isQuick(a)) || a.name.localeCompare(b.name, "de"));
}

/** Alle dürfen lesen, damit auch Kinder und Betreuung danach kochen können. */
export async function getRecipesPageData() {
  const context = await requireEverydayContext();
  const familyId = context.family.id;
  const [dishes, plans] = await Promise.all([
    db.dish.findMany({ where: { familyId }, orderBy: { name: "asc" }, include: { ratings: activeRatings } }),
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
  const [dish, members] = await Promise.all([
    db.dish.findFirst({ where: { id: dishId, familyId: context.family.id }, include: { ratings: activeRatings } }),
    db.familyMember.findMany({ where: { familyId: context.family.id, archivedAt: null }, orderBy: [{ role: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, icon: true, role: true } }),
  ]);
  return {
    context,
    dish,
    members: members.map((member) => ({
      ...member,
      rating: dish?.ratings.find(({ familyMemberId }) => familyMemberId === member.id)?.rating ?? null,
      canRate: canRateForMember(context.role, context.familyMemberId, member.id),
    })),
  };
}

export async function rateDish(dishId: string, familyMemberId: string, formData: FormData) {
  const context = await requireEverydayContext();
  const familyId = context.family.id;
  if (!canRateForMember(context.role, context.familyMemberId, familyMemberId)) redirect("/app/no-access");
  const rating = parseRating(formData.get("rating"));
  const [dish, member] = await Promise.all([
    db.dish.findFirst({ where: { id: dishId, familyId }, select: { id: true } }),
    db.familyMember.findFirst({ where: { id: familyMemberId, familyId, archivedAt: null }, select: { id: true } }),
  ]);
  if (!dish || !member || rating === null) redirect(`${recipesPath}?error=not-found`);
  const key = { dishId: dish.id, familyMemberId: member.id };
  if (rating === 0) await db.dishRating.deleteMany({ where: key });
  else await db.dishRating.upsert({ where: { dishId_familyMemberId: key }, create: { ...key, rating }, update: { rating } });
}

/** Angehakte Geräte sind an. Die Anleitungen ausgeschalteter Geräte bleiben gespeichert. */
export async function saveKitchenDevices(formData: FormData) {
  const context = await requireFamilyAdmin();
  const enabled = formData.getAll("device");
  const disabledDevices = kitchenDevices.map(({ key }) => key).filter((key) => !enabled.includes(key));
  await db.family.update({ where: { id: context.family.id }, data: { disabledDevices } });
}

/** Liest ein Rezept aus dem Internet als Vorschlag für das Formular. Gespeichert wird hier nichts. */
export async function loadRecipeFromLink(input: string | undefined) {
  const context = await requireFamilyAdmin();
  const link = parseRecipeLink(input);
  const empty = { name: "", servings: DEFAULT_SERVINGS, minutes: null, link, ingredients: null, note: null, categories: [], steps: null, thermomixSteps: null, airfryerSteps: null };
  if (!link) return { link: null, recipe: empty, notes: input ? ["Das ist kein gültiger Link. Er muss mit https:// oder http:// beginnen."] : [] };

  const byHand = "Du kannst es hier von Hand eintragen, der Link steht schon drin.";
  const html = await fetchPublicText(link, "Recipe").catch(() => null);
  if (html === null) return { link, recipe: empty, notes: [`Die Seite ließ sich nicht laden. Manche Seiten sperren das oder verlangen eine Anmeldung. ${byHand}`] };
  const found = readRecipeFromHtml(html);
  if (!found) return { link, recipe: empty, notes: [`Auf dieser Seite wurde kein lesbares Rezept gefunden. ${byHand}`] };

  const { shortened, ...recipe } = found;
  const exists = await db.dish.findUnique({ where: { familyId_nameKey: { familyId: context.family.id, nameKey: dishKey(recipe.name) } }, select: { id: true } });
  return {
    link,
    recipe: { ...empty, ...recipe, servings: recipe.servings ?? DEFAULT_SERVINGS },
    notes: [
      ...(exists ? [`„${recipe.name}“ gibt es bei euch schon. Gib diesem Rezept bitte einen anderen Namen.`] : []),
      ...(recipe.servings === null ? [`Die Portionen standen nicht dabei. Bitte prüfe, ob ${DEFAULT_SERVINGS} stimmt.`] : []),
      ...(shortened ? ["Das Rezept war zu lang und wurde gekürzt. Bitte prüfe das Ende der Zutaten und Schritte."] : []),
    ],
  };
}

export async function saveDish(formData: FormData, dishId?: string): Promise<string> {
  const context = await requireFamilyAdmin();
  const familyId = context.family.id;
  const data = parseDish({ ...Object.fromEntries(["name", "ingredients", "note", "servings", "minutes", "link", "steps", "thermomixSteps", "airfryerSteps"].map((key) => [key, formData.get(key)?.toString()])), categories: formData.getAll("categories") });
  const path = dishId ? `${recipesPath}/${dishId}` : recipesPath;
  if (!data) redirect(`${path}?error=invalid-dish`);
  let changed = { count: 1 };
  let id = dishId ?? "";
  try {
    if (dishId) changed = await db.dish.updateMany({ where: { id: dishId, familyId }, data });
    else ({ id } = await db.dish.create({ data: { ...data, familyId, createdByUserId: context.user.id }, select: { id: true } }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect(`${path}?error=dish-exists`);
    throw error;
  }
  requireOneChanged(changed, recipesPath);
  return id;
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
