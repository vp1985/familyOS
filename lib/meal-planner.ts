import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { withHolidays } from "@/lib/holidays";
import { getBirthdays, withBirthdays } from "@/lib/birthdays";
import { parseServings } from "@/lib/dish-input";
import { getDishes } from "@/lib/dishes";
import { requireOneChanged } from "@/lib/owned-record";
import { eventsBetween, formatDayLabel, getWeekRange, groupEventsByDay } from "@/lib/calendar";
import { getViewPeriod, parseCalendarDate } from "@/lib/calendar-view";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { wallNow } from "@/lib/local-time";
import { findCookConflicts } from "@/lib/meal-conflicts";

export { formatDayLabel, getWeekRange };

export type MealKind = "BREAKFAST" | "LUNCH" | "DINNER" | "UNSPECIFIED";

type InvalidInput = { success: false };

const mealKindOrder: Record<MealKind, number> = {
  BREAKFAST: 1,
  LUNCH: 2,
  DINNER: 3,
  UNSPECIFIED: 4,
};

const mealKindLabels: Record<MealKind, string> = {
  BREAKFAST: "Frühstück",
  LUNCH: "Mittag",
  DINNER: "Abendessen",
  UNSPECIFIED: "Essen",
};

const mealPlanInputSchema = z.object({
  dishName: z.string().trim().min(2),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealKind: z.enum(["BREAKFAST", "LUNCH", "DINNER", "UNSPECIFIED"]).optional().or(z.literal("")),
  note: z.string().trim().optional(),
  ingredients: z.string().trim().max(2000).optional(),
  familyMemberId: z.string().trim().optional(),
  cookMemberId: z.string().trim().optional(),
  visibleInNutrition: z.string().optional(),
});

function invalid(): InvalidInput {
  return { success: false };
}

export function isInvalidInput<T>(input: T | InvalidInput): input is InvalidInput {
  return typeof input === "object" && input !== null && "success" in input && input.success === false;
}

function parseUtcDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const value = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return null;

  return value;
}

export function parseMealPlanInput(input: {
  dishName?: string;
  plannedDate?: string;
  mealKind?: string;
  note?: string;
  ingredients?: string;
  familyMemberId?: string;
  cookMemberId?: string;
  visibleInNutrition?: string;
}) {
  const parsed = mealPlanInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  const plannedDate = parseUtcDate(parsed.data.plannedDate);
  if (!plannedDate) return invalid();

  return {
    dishName: parsed.data.dishName,
    plannedDate,
    mealKind: (parsed.data.mealKind || "UNSPECIFIED") as MealKind,
    note: parsed.data.note ?? "",
    ingredients: parsed.data.ingredients ?? "",
    familyMemberId: parsed.data.familyMemberId || null,
    cookMemberId: parsed.data.cookMemberId || null,
    visibleInNutrition: parsed.data.visibleInNutrition !== "off",
    sourceApp: "familyos" as const,
  };
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export type MealPlanLike = {
  id: string;
  dishName: string;
  plannedDate: Date;
  mealKind: MealKind | string;
};

export function mealKindLabel(kind: MealKind | string) {
  return mealKindLabels[(kind as MealKind) in mealKindLabels ? (kind as MealKind) : "UNSPECIFIED"];
}

/** Kurzfassung für Startseite und Tafel, z. B. „Abendessen · für Mia · Alex kocht“. */
export function mealDetail(meal: { mealKind: string; member: { name: string } | null; cook: { name: string } | null }) {
  return [mealKindLabel(meal.mealKind), meal.member && `für ${meal.member.name}`, meal.cook && `${meal.cook.name} kocht`].filter(Boolean).join(" · ");
}

export function groupMealPlansByDay<T extends MealPlanLike>(plans: T[], weekStart: Date, dayCount = 7) {
  return Array.from({ length: dayCount }).map((_, index) => {
    const date = new Date(weekStart);
    date.setUTCDate(weekStart.getUTCDate() + index);
    const key = dayKey(date);

    return {
      date,
      key,
      label: formatDayLabel(date),
      plans: plans
        .filter((plan) => dayKey(plan.plannedDate) === key)
        .sort((a, b) => (mealKindOrder[a.mealKind as MealKind] ?? 99) - (mealKindOrder[b.mealKind as MealKind] ?? 99) || a.dishName.localeCompare(b.dishName, "de")),
    };
  });
}

export function buildNutritionDishSuggestions(plans: Array<{ dishName: string; plannedDate: Date; visibleInNutrition: boolean }>) {
  const byName = new Map<string, { dishName: string; lastPlannedDate: Date; sourceApp: "familyos" }>();

  for (const plan of plans) {
    if (!plan.visibleInNutrition) continue;
    const dishName = plan.dishName.trim();
    if (!dishName) continue;
    const key = dishName.toLocaleLowerCase("de-DE");
    const existing = byName.get(key);
    if (!existing || plan.plannedDate > existing.lastPlannedDate) {
      byName.set(key, { dishName: existing?.dishName ?? dishName, lastPlannedDate: plan.plannedDate, sourceApp: "familyos" });
    }
  }

  return Array.from(byName.values()).sort((a, b) => b.lastPlannedDate.getTime() - a.lastPlannedDate.getTime() || a.dishName.localeCompare(b.dishName, "de"));
}

export type MealView = "week" | "fourweeks";

export const parseMealView = (value?: string): MealView | null => value === "week" || value === "fourweeks" ? value : null;

export async function getMealPlannerPageData(view: MealView, dateParam?: string) {
  const context = await requireEverydayContext();
  const date = parseCalendarDate(dateParam) ?? wallNow();
  const period = getViewPeriod(view, date);
  const familyId = context.family.id;

  const [members, plans, events, dishes, birthdays] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    db.mealPlanEntry.findMany({
      where: { familyId, plannedDate: { gte: period.start, lt: period.end } },
      include: { member: true, cook: { select: { name: true } } },
      orderBy: [{ plannedDate: "asc" }, { mealKind: "asc" }, { createdAt: "asc" }],
    }),
    db.calendarEvent.findMany({
      where: { familyId, ...eventsBetween(period) },
      select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true, familyMemberId: true, member: { select: { name: true, color: true } } },
      orderBy: { startsAt: "asc" },
    }),
    getDishes(familyId),
    getBirthdays(familyId),
  ]);

  const dayCount = view === "fourweeks" ? 28 : 7;
  const eventDays = groupEventsByDay(events, period.start, dayCount);
  const days = groupMealPlansByDay(plans, period.start, dayCount).map((day, index) => ({
    ...day,
    plans: day.plans.map((plan) => ({ ...plan, conflicts: findCookConflicts(plan, eventDays[index].events, context.family) })),
    events: eventDays[index].events,
  }));
  return { context, members, dishes, date, days: withBirthdays(withHolidays(days, context.family.holidayState), birthdays) };
}

export async function saveMealPlanEntry(formData: FormData, entryId?: string) {
  const context = await requireFamilyAdmin();
  const parsed = parseMealPlanInput({
    dishName: formData.get("dishName")?.toString(),
    plannedDate: formData.get("plannedDate")?.toString(),
    mealKind: formData.get("mealKind")?.toString(),
    note: formData.get("note")?.toString(),
    ingredients: formData.get("ingredients")?.toString(),
    familyMemberId: formData.get("familyMemberId")?.toString(),
    cookMemberId: formData.get("cookMemberId")?.toString(),
    visibleInNutrition: formData.get("visibleInNutrition")?.toString() ?? "off",
  });

  if (isInvalidInput(parsed)) redirect("/app/meals?error=invalid-plan");

  const memberIds = [...new Set([parsed.familyMemberId, parsed.cookMemberId].filter((id) => id !== null))];
  if (memberIds.length > 0) {
    const found = await db.familyMember.count({ where: { archivedAt: null, id: { in: memberIds }, familyId: context.family.id } });
    if (found !== memberIds.length) redirect("/app/meals?error=invalid-member");
  }

  const data = {
    familyMemberId: parsed.familyMemberId,
    cookMemberId: parsed.cookMemberId,
    dishName: parsed.dishName,
    plannedDate: parsed.plannedDate,
    mealKind: parsed.mealKind,
    note: parsed.note || null,
    ingredients: parsed.ingredients || null,
    servings: parseServings(formData.get("servings")),
    visibleInNutrition: parsed.visibleInNutrition,
  };
  if (entryId) {
    requireOneChanged(await db.mealPlanEntry.updateMany({ where: { id: entryId, familyId: context.family.id }, data }), "/app/meals");
    return;
  }
  await db.mealPlanEntry.create({ data: { ...data, sourceApp: parsed.sourceApp, familyId: context.family.id, createdByUserId: context.user.id } });
}

export async function deleteMealPlanEntry(entryId: string) {
  const context = await requireFamilyAdmin();
  await db.mealPlanEntry.deleteMany({ where: { id: entryId, familyId: context.family.id } });
}

export async function getFamilyNutritionSuggestionsForUser(userEmail: string) {
  const familyUsers = await db.familyUser.findMany({
    where: { user: { email: userEmail } },
    include: { family: { include: { mealPlanEntries: true } } },
  });
  return buildNutritionDishSuggestions(familyUsers.flatMap((familyUser) => familyUser.family.mealPlanEntries));
}
