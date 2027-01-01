import { addWallDays, formatWallDate, startOfWallDay } from "@/lib/local-time";

export const calendarViews = [
  { key: "year", label: "Jahr" },
  { key: "month", label: "Monat" },
  { key: "fourweeks", label: "4 Wochen" },
  { key: "week", label: "Woche" },
  { key: "day", label: "Tag" },
] as const;

export type CalendarView = (typeof calendarViews)[number]["key"];

/** Merkt sich die zuletzt gewählte Ansicht je Gerät. */
export const calendarViewCookie = "familyos_calendar_view";

export function parseCalendarView(value?: string): CalendarView | null {
  return calendarViews.find((view) => view.key === value)?.key ?? null;
}

/** Liest YYYY-MM-DD als Wandzeit; erfundene Tage wie der 31. Februar gelten nicht. */
export function parseCalendarDate(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

const monthStart = (date: Date, offset = 0) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
const yearStart = (date: Date, offset = 0) => new Date(Date.UTC(date.getUTCFullYear() + offset, 0, 1));

export function mondayOf(date: Date) {
  return addWallDays(startOfWallDay(date), -((date.getUTCDay() + 6) % 7));
}

/** Kalenderwoche nach ISO 8601: Die Woche gehört zu dem Jahr, in dem ihr Donnerstag liegt. */
export function weekNumber(date: Date) {
  const thursday = addWallDays(mondayOf(date), 3);
  return Math.floor((thursday.getTime() - yearStart(thursday).getTime()) / (7 * 86_400_000)) + 1;
}

export function isWeekend(date: Date) {
  return date.getUTCDay() === 0 || date.getUTCDay() === 6;
}

/** Der eigentliche Zeitraum einer Ansicht; `end` gehört nicht mehr dazu. */
export function getViewPeriod(view: CalendarView, date: Date): { start: Date; end: Date } {
  if (view === "year") return { start: yearStart(date), end: yearStart(date, 1) };
  if (view === "month") return { start: monthStart(date), end: monthStart(date, 1) };
  if (view === "day") return { start: startOfWallDay(date), end: addWallDays(startOfWallDay(date), 1) };
  const start = mondayOf(date);
  return { start, end: addWallDays(start, view === "fourweeks" ? 28 : 7) };
}

/** Die angezeigten Tage: Der Monat wird auf ganze Wochen aufgefüllt. */
export function getVisibleRange(view: CalendarView, date: Date) {
  const period = getViewPeriod(view, date);
  if (view !== "month") return period;
  return { start: mondayOf(period.start), end: addWallDays(mondayOf(addWallDays(period.end, -1)), 7) };
}

export function shiftView(view: CalendarView, date: Date, direction: 1 | -1) {
  const { start, end } = getViewPeriod(view, date);
  if (direction === 1) return end;
  if (view === "fourweeks") return addWallDays(start, -28);
  return getViewPeriod(view, addWallDays(start, -1)).start;
}

export function formatViewTitle(view: CalendarView, date: Date) {
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" }).format(date);
  if (view === "year") return String(date.getUTCFullYear());
  if (view === "month") return format({ month: "long", year: "numeric" });
  if (view === "day") return `${format({ weekday: "long", day: "numeric", month: "long", year: "numeric" })} · KW ${weekNumber(date)}`;
  const { start, end } = getViewPeriod(view, date);
  return `${view === "week" ? `KW ${weekNumber(start)} · ` : ""}${formatWallDate(start)} – ${formatWallDate(addWallDays(end, -1))}`;
}

/** Ausgeblendete Personen je Gerät, mit Punkten getrennt. */
export const calendarHiddenCookie = "familyos_calendar_hidden";
/** Steht im Cookie für Termine der ganzen Familie. */
export const wholeFamilyKey = "family";

/** Nur bekannte Personen zählen. Sonst bliebe etwas ausgeblendet, das sich nicht mehr einblenden lässt. */
export function parseHiddenPeople(value: string | undefined, memberIds: string[]) {
  const hidden = new Set(value?.split("."));
  return [wholeFamilyKey, ...memberIds].filter((key) => hidden.has(key));
}

/** Ein direkt geöffneter Termin bleibt sichtbar, auch wenn seine Person ausgeblendet ist. */
export function hideEventsOf<E extends { id: string; familyMemberId: string | null }, D extends { events: E[] }>(days: D[], hidden: string[], openEventId?: string) {
  return days.map((day) => {
    const events = day.events.filter((event) => event.id === openEventId || !hidden.includes(event.familyMemberId ?? wholeFamilyKey));
    return { ...day, events, hiddenCount: day.events.length - events.length };
  });
}
