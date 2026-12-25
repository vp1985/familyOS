import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { canEditShoppingItem } from "@/lib/family-access-policy";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { budgetMonthKey } from "@/lib/household-budget";
import { parseEuroToCents } from "@/lib/money";
import { requireOneChanged } from "@/lib/owned-record";
import { guessShoppingSection, parseShoppingLines, shoppingNameKey, shoppingSections, type ShoppingSectionKey } from "@/lib/shopping-format";

const PATH = "/app/shopping";
const sectionSchema = z.enum(shoppingSections.map((section) => section.key) as [ShoppingSectionKey, ...ShoppingSectionKey[]]);
const itemSchema = z.object({ name: z.string().trim().min(1).max(80), quantity: z.string().trim().max(40), section: sectionSchema });
const purchaseSchema = z.object({
  title: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(40),
  occurredAt: z.iso.date(),
});

export async function getShoppingPageData() {
  const context = await requireEverydayContext();
  const items = await db.shoppingItem.findMany({
    where: { familyId: context.family.id },
    include: { createdBy: { select: { name: true } }, checkedBy: { select: { name: true } }, mealPlanEntry: { select: { dishName: true } } },
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
  });
  return {
    context,
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      section: item.section,
      checked: item.checkedAt !== null,
      checkedBy: item.checkedBy?.name ?? null,
      origin: item.mealPlanEntry ? `für ${item.mealPlanEntry.dishName}` : `von ${item.createdBy.name}`,
      canEdit: canEditShoppingItem(context.role, context.user.id, item.createdByUserId),
    })),
  };
}

export async function addShoppingItems(formData: FormData) {
  const context = await requireEverydayContext();
  const lines = parseShoppingLines(formData.get("text")?.toString() ?? "");
  if (lines.length === 0) redirect(`${PATH}?error=invalid-shopping-item`);
  const chosen = sectionSchema.safeParse(formData.get("section")?.toString());

  // Was schon offen auf der Liste steht, kommt nicht doppelt dazu. Eine andere Menge wird ein eigener Eintrag.
  const open = await db.shoppingItem.findMany({ where: { familyId: context.family.id, checkedAt: null }, select: { name: true, quantity: true } });
  const listed = (line: { name: string; quantity: string | null }) => open.some((item) => shoppingNameKey(item.name) === shoppingNameKey(line.name) && (!line.quantity || item.quantity === line.quantity));
  await db.shoppingItem.createMany({
    data: lines.filter((line) => !listed(line)).map((line) => ({
      ...line,
      section: chosen.success ? chosen.data : guessShoppingSection(line.name, line.quantity),
      familyId: context.family.id,
      createdByUserId: context.user.id,
    })),
  });
}

/** Ohne eigene Rechteprüfung. `userId` ist leer, wenn an der Familientafel niemand Bestimmtes abhakt. */
export async function setFamilyShoppingItemChecked(familyId: string, userId: string | null, itemId: string, checked: boolean) {
  await db.shoppingItem.updateMany({
    where: { id: itemId, familyId, checkedAt: checked ? null : { not: null } },
    data: checked ? { checkedAt: new Date(), checkedByUserId: userId } : { checkedAt: null, checkedByUserId: null },
  });
}

/** Setzt den Zustand ausdrücklich, damit zwei Personen sich beim Abhaken nicht gegenseitig zurücksetzen. */
export async function setShoppingItemChecked(itemId: string, checked: boolean) {
  const context = await requireEverydayContext();
  await setFamilyShoppingItemChecked(context.family.id, context.user.id, itemId, checked);
}

function editableItemFilter(context: Awaited<ReturnType<typeof requireEverydayContext>>, itemId: string) {
  return { id: itemId, familyId: context.family.id, ...(context.canManage ? {} : { createdByUserId: context.user.id }) };
}

export async function updateShoppingItem(itemId: string, formData: FormData) {
  const context = await requireEverydayContext();
  const parsed = itemSchema.safeParse({
    name: formData.get("name")?.toString(),
    quantity: formData.get("quantity")?.toString() ?? "",
    section: formData.get("section")?.toString(),
  });
  if (!parsed.success) redirect(`${PATH}?error=invalid-shopping-item`);
  requireOneChanged(await db.shoppingItem.updateMany({ where: editableItemFilter(context, itemId), data: { ...parsed.data, quantity: parsed.data.quantity || null } }), PATH);
}

export async function deleteShoppingItem(itemId: string) {
  const context = await requireEverydayContext();
  requireOneChanged(await db.shoppingItem.deleteMany({ where: editableItemFilter(context, itemId) }), PATH);
}

/** Übernimmt die Zutaten eines Gerichts. Was davon schon auf der Liste steht, wird übersprungen. */
export async function addMealIngredients(mealPlanEntryId: string) {
  const context = await requireEverydayContext();
  const meal = await db.mealPlanEntry.findFirst({ where: { id: mealPlanEntryId, familyId: context.family.id } });
  if (!meal) redirect("/app/meals?error=not-found");
  const lines = parseShoppingLines(meal.ingredients ?? "");
  if (lines.length === 0) redirect("/app/meals?error=no-ingredients");
  await db.$transaction([
    db.shoppingItem.createMany({
      data: lines.map((line) => ({ ...line, section: guessShoppingSection(line.name, line.quantity), familyId: context.family.id, mealPlanEntryId: meal.id, createdByUserId: context.user.id })),
      skipDuplicates: true,
    }),
    db.mealPlanEntry.updateMany({ where: { id: meal.id, familyId: context.family.id }, data: { ingredientsListedAt: new Date() } }),
  ]);
}

/** Räumt Abgehaktes weg und bucht den Betrag, falls angegeben. Ein zweiter Klick findet nichts mehr und bucht nicht doppelt. */
export async function finishShopping(formData: FormData) {
  const context = await requireFamilyAdmin();
  const amount = formData.get("amount")?.toString().trim();
  let entry = null;
  if (amount) {
    const amountCents = parseEuroToCents(amount);
    if (!amountCents || amountCents <= 0) redirect(`${PATH}?error=invalid-amount`);
    const parsed = purchaseSchema.safeParse({
      title: formData.get("title")?.toString(),
      category: formData.get("category")?.toString(),
      occurredAt: formData.get("occurredAt")?.toString(),
    });
    if (!parsed.success) redirect(`${PATH}?error=invalid-entry`);
    const occurredAt = new Date(`${parsed.data.occurredAt}T12:00:00`);
    entry = { title: parsed.data.title, category: parsed.data.category, amountCents, direction: "EXPENSE" as const, occurredAt, monthKey: budgetMonthKey(occurredAt), familyId: context.family.id, createdByUserId: context.user.id };
  }

  const removed = await db.$transaction(async (tx) => {
    const { count } = await tx.shoppingItem.deleteMany({ where: { familyId: context.family.id, checkedAt: { not: null } } });
    if (count > 0 && entry) await tx.householdBudgetEntry.create({ data: entry });
    return count;
  });
  if (removed === 0) redirect(`${PATH}?error=nothing-checked`);
}
