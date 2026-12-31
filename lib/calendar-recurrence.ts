import type { CalendarFrequency } from "@prisma/client";
import { addWallDays, startOfWallDay } from "@/lib/local-time";

export const calendarFrequencies: Array<{ key: CalendarFrequency; label: string }> = [
  { key: "daily", label: "Täglich" },
  { key: "weekdays", label: "Montag bis Freitag" },
  { key: "weekly", label: "Jede Woche" },
  { key: "biweekly", label: "Alle zwei Wochen" },
  { key: "monthly", label: "Jeden Monat" },
  { key: "yearly", label: "Jedes Jahr" },
];

export function parseCalendarFrequency(value?: string | null): CalendarFrequency | null {
  return calendarFrequencies.find(({ key }) => key === value)?.key ?? null;
}

export function frequencyLabel(frequency: CalendarFrequency) {
  return calendarFrequencies.find(({ key }) => key === frequency)!.label;
}

/** Derselbe Tag einige Monate später. Fehlt er dort, gilt der letzte Tag des Monats. */
function addMonths(date: Date, months: number) {
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, Math.min(date.getUTCDate(), lastDay)));
  return new Date(next.getTime() + (date.getTime() - startOfWallDay(date).getTime()));
}

/** Alle Anfänge einer Serie ab `from`; `to` gehört nicht mehr dazu. Gerechnet wird immer vom ersten Termin aus. */
export function recurrenceStarts(first: Date, frequency: CalendarFrequency, from: Date, to: Date) {
  const starts: Date[] = [];
  for (let step = 0; ; step += 1) {
    const date = frequency === "monthly" ? addMonths(first, step)
      : frequency === "yearly" ? addMonths(first, step * 12)
        : addWallDays(first, step * (frequency === "weekly" ? 7 : frequency === "biweekly" ? 14 : 1));
    if (date >= to) return starts;
    if (date < from) continue;
    if (frequency === "weekdays" && (date.getUTCDay() === 0 || date.getUTCDay() === 6)) continue;
    starts.push(date);
  }
}
