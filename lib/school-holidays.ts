import type { HolidayState } from "@/lib/holidays";

export type SchoolHoliday = { name: string; from: string; to: string };

const range = (name: string, from: string, to = from): SchoolHoliday => ({ name, from, to });

/**
 * Schulferien legt jedes Land selbst fest, sie lassen sich nicht berechnen. Erster und letzter Ferientag, aufsteigend.
 * Niedersachsen: Ferienordnung für die Schuljahre 2024/2025 bis 2029/2030, https://www.mk.niedersachsen.de/download/97935
 * Auf einigen Nordseeinseln gelten andere Termine.
 */
export const schoolHolidays: Partial<Record<HolidayState, SchoolHoliday[]>> = {
  NI: [
    range("Sommerferien", "2026-07-02", "2026-08-12"),
    range("Herbstferien", "2026-10-12", "2026-10-24"),
    range("Weihnachtsferien", "2026-12-23", "2027-01-09"),
    range("Halbjahresferien", "2027-02-01", "2027-02-02"),
    range("Osterferien", "2027-03-22", "2027-04-03"),
    range("Ferientag nach Himmelfahrt", "2027-05-07"),
    range("Ferientag nach Pfingsten", "2027-05-18"),
    range("Sommerferien", "2027-07-08", "2027-08-18"),
    range("Herbstferien", "2027-10-16", "2027-10-30"),
    range("Weihnachtsferien", "2027-12-23", "2028-01-08"),
    range("Halbjahresferien", "2028-01-31", "2028-02-01"),
    range("Osterferien", "2028-04-10", "2028-04-22"),
    range("Ferientag nach Himmelfahrt", "2028-05-26"),
    range("Ferientag nach Pfingsten", "2028-06-06"),
    range("Sommerferien", "2028-07-20", "2028-08-30"),
    range("Unterrichtsfrei", "2028-10-02"),
    range("Herbstferien", "2028-10-23", "2028-11-04"),
    range("Weihnachtsferien", "2028-12-27", "2029-01-06"),
    range("Halbjahresferien", "2029-02-01", "2029-02-02"),
    range("Osterferien", "2029-03-19", "2029-04-03"),
    range("Ferientag nach Himmelfahrt", "2029-05-11"),
    range("Ferientag nach Pfingsten", "2029-05-22"),
    range("Sommerferien", "2029-07-19", "2029-08-29"),
    range("Unterrichtsfrei", "2029-10-04", "2029-10-05"),
    range("Herbstferien", "2029-10-22", "2029-11-02"),
    range("Weihnachtsferien", "2029-12-21", "2030-01-05"),
    range("Halbjahresferien", "2030-01-31", "2030-02-01"),
    range("Osterferien", "2030-04-08", "2030-04-23"),
    range("Ferientag nach Himmelfahrt", "2030-05-31"),
    range("Ferientag nach Pfingsten", "2030-06-11"),
    range("Sommerferien", "2030-07-11", "2030-08-21"),
  ],
};

const listFor = (state: string | null | undefined) => state && Object.hasOwn(schoolHolidays, state) ? schoolHolidays[state as HolidayState]! : [];
const keyOf = (date: Date) => date.toISOString().slice(0, 10);

export function getSchoolHoliday(state: string | null | undefined, date: Date): SchoolHoliday | null {
  const key = keyOf(date);
  return listFor(state).find(({ from, to }) => from <= key && key <= to) ?? null;
}

/** Für Startseite und Tafel: die laufenden Ferien, sonst die nächsten, wenn sie in höchstens zwei Wochen beginnen. */
export function getSchoolHolidayNotice(state: string | null | undefined, today: Date): { title: string; detail: string } | null {
  const key = keyOf(today);
  const limit = keyOf(new Date(today.getTime() + 14 * 86_400_000));
  const next = listFor(state).find(({ from, to }) => to >= key && from <= limit);
  if (!next) return null;
  const format = (day: string) => new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));
  if (next.from > key) return { title: next.name, detail: next.from === next.to ? `am ${format(next.from)}` : `ab ${format(next.from)}` };
  return { title: next.name, detail: next.to === key ? next.from === next.to ? "nur heute" : "letzter Tag" : `bis ${format(next.to)}` };
}
