import { addWallDays, startOfWallDay } from "@/lib/local-time";

/** Termine im Essensplan sind nur ein Hinweis. Umgeplant wird immer von Hand. */
export type MealTimes = { breakfastTime: string; lunchTime: string; dinnerTime: string };

const MINUTE_MS = 60_000;
const COOKING_MINUTES = 60;
const EATING_MINUTES = 30;
/** Termine ohne Ende zählen eine Stunde. */
const OPEN_EVENT_MINUTES = 60;

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseMealTimes(input: Record<keyof MealTimes, unknown>): MealTimes | null {
  const { breakfastTime, lunchTime, dinnerTime } = input;
  const valid = (value: unknown): value is string => typeof value === "string" && timePattern.test(value);
  if (!valid(breakfastTime) || !valid(lunchTime) || !valid(dinnerTime)) return null;
  return breakfastTime < lunchTime && lunchTime < dinnerTime ? { breakfastTime, lunchTime, dinnerTime } : null;
}

/** Uhrzeit der Mahlzeit; „Sonstiges“ hat keine. */
export function mealTimeOf(kind: string, times: MealTimes): string | null {
  if (kind === "BREAKFAST") return times.breakfastTime;
  if (kind === "LUNCH") return times.lunchTime;
  return kind === "DINNER" ? times.dinnerTime : null;
}

/** Termine der kochenden Person, die in die Stunde vor dem Essen oder das Essen selbst fallen. */
export function findCookConflicts<T extends { familyMemberId: string | null; startsAt: Date; endsAt: Date | null; allDay: boolean }>(
  plan: { plannedDate: Date; mealKind: string; cookMemberId: string | null },
  events: T[],
  times: MealTimes,
): T[] {
  const time = mealTimeOf(plan.mealKind, times);
  if (!plan.cookMemberId || !time) return [];
  const [hours, minutes] = time.split(":").map(Number);
  const day = startOfWallDay(plan.plannedDate);
  const mealAt = day.getTime() + (hours * 60 + minutes) * MINUTE_MS;
  const from = mealAt - COOKING_MINUTES * MINUTE_MS;
  const until = mealAt + EATING_MINUTES * MINUTE_MS;

  return events.filter((event) => {
    if (event.familyMemberId !== plan.cookMemberId) return false;
    const start = event.startsAt.getTime();
    if (event.allDay) return start <= day.getTime() && (event.endsAt ?? addWallDays(event.startsAt, 1)) > day;
    const end = event.endsAt && event.endsAt > event.startsAt ? event.endsAt.getTime() : start + OPEN_EVENT_MINUTES * MINUTE_MS;
    return start < until && end > from;
  });
}
