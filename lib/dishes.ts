import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import { requireOneChanged } from "@/lib/owned-record";

/** Lieblingsgerichte sind Vorlagen: Ein Essensplan-Eintrag übernimmt die Werte und bleibt danach unabhängig. */
const dishSchema = z.object({
  name: z.string().trim().min(2).max(120),
  ingredients: z.string().trim().max(2000),
  note: z.string().trim().max(2000),
});

/** „Nudeln“ und „ nudeln “ sind dasselbe Gericht. */
export const dishKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");

export function parseDish(input: { name?: string; ingredients?: string | null; note?: string | null; quick?: string }) {
  const parsed = dishSchema.safeParse({ name: input.name, ingredients: input.ingredients ?? "", note: input.note ?? "" });
  if (!parsed.success) return null;
  const { name, ingredients, note } = parsed.data;
  return { name, nameKey: dishKey(name), ingredients: ingredients || null, note: note || null, isQuick: input.quick === "on" };
}

/** Schnelle Gerichte zuerst, sonst nach dem Alphabet. Dazu, wann es das Gericht zuletzt gab. */
export async function getDishes(familyId: string, today: Date) {
  const [dishes, plans] = await Promise.all([
    db.dish.findMany({ where: { familyId } }),
    db.mealPlanEntry.groupBy({ by: ["dishName"], where: { familyId, plannedDate: { lte: today } }, _max: { plannedDate: true } }),
  ]);
  const lastByKey = new Map<string, Date>();
  for (const { dishName, _max } of plans) {
    const key = dishKey(dishName);
    const known = lastByKey.get(key);
    if (_max.plannedDate && (!known || _max.plannedDate > known)) lastByKey.set(key, _max.plannedDate);
  }
  return dishes
    .sort((a, b) => Number(b.isQuick) - Number(a.isQuick) || a.name.localeCompare(b.name, "de"))
    .map(({ id, name, nameKey, ingredients, note, isQuick }) => ({ id, name, nameKey, ingredients, note, isQuick, lastPlanned: lastByKey.get(nameKey) ?? null }));
}

export async function saveDish(formData: FormData, dishId?: string) {
  const context = await requireFamilyAdmin();
  const familyId = context.family.id;
  const data = parseDish({
    name: formData.get("name")?.toString(),
    ingredients: formData.get("ingredients")?.toString(),
    note: formData.get("note")?.toString(),
    quick: formData.get("isQuick")?.toString(),
  });
  if (!data) redirect("/app/meals?error=invalid-dish");
  let changed = { count: 1 };
  try {
    if (dishId) changed = await db.dish.updateMany({ where: { id: dishId, familyId }, data });
    else await db.dish.create({ data: { ...data, familyId, createdByUserId: context.user.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect("/app/meals?error=dish-exists");
    throw error;
  }
  requireOneChanged(changed, "/app/meals");
}

/** Merkt ein geplantes Essen. Gibt es das Gericht schon, bleibt es, wie es ist. */
export async function rememberMeal(mealPlanEntryId: string) {
  const context = await requireFamilyAdmin();
  const meal = await db.mealPlanEntry.findFirst({ where: { id: mealPlanEntryId, familyId: context.family.id }, select: { dishName: true, ingredients: true, note: true } });
  if (!meal) redirect("/app/meals?error=not-found");
  const data = parseDish({ name: meal.dishName, ingredients: meal.ingredients, note: meal.note });
  if (!data) redirect("/app/meals?error=invalid-dish");
  await db.dish.createMany({ data: [{ ...data, familyId: context.family.id, createdByUserId: context.user.id }], skipDuplicates: true });
}

export async function deleteDish(dishId: string) {
  const context = await requireFamilyAdmin();
  await db.dish.deleteMany({ where: { id: dishId, familyId: context.family.id } });
}
