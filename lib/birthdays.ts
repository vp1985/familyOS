import { z } from "zod";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import { addWallDays, startOfWallDay, todayKey } from "@/lib/local-time";
import { requireOneChanged } from "@/lib/owned-record";
import { redirect } from "next/navigation";

/** Wie Feiertage werden Geburtstage je Tag berechnet und nie als Termine gespeichert. */
export type Birthday = { id: string; name: string; day: number; month: number; year: number | null; fromProfile: boolean };
export type BirthdayOnDay = { id: string; title: string };

const isLeapYear = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

/** Wer am 29. Februar geboren ist, hat in anderen Jahren am 1. März Geburtstag. */
function dateInYear({ day, month }: Birthday, year: number) {
  return day === 29 && month === 2 && !isLeapYear(year) ? new Date(Date.UTC(year, 2, 1)) : new Date(Date.UTC(year, month - 1, day));
}

/** Steht immer neben einer 🎂, darum reicht ohne Jahrgang der Name. */
export function birthdayTitle({ name, year }: Birthday, inYear: number) {
  return year === null ? name : `${name} wird ${inYear - year}`;
}

export function getBirthdaysOn(birthdays: Birthday[], date: Date): BirthdayOnDay[] {
  const day = startOfWallDay(date);
  const year = day.getUTCFullYear();
  return birthdays
    .filter((birthday) => (birthday.year === null || birthday.year < year) && dateInYear(birthday, year).getTime() === day.getTime())
    .map((birthday) => ({ id: birthday.id, title: birthdayTitle(birthday, year) }));
}

export function withBirthdays<T extends { date: Date }>(days: T[], birthdays: Birthday[]) {
  return days.map((day) => ({ ...day, birthdays: getBirthdaysOn(birthdays, day.date) }));
}

/** Für die Startseite: heute und die nächsten sieben Tage, damit Zeit für ein Geschenk bleibt. */
export function getUpcomingBirthdays(birthdays: Birthday[], now: Date) {
  const today = startOfWallDay(now);
  return Array.from({ length: 8 }, (_, offset) => offset).flatMap((offset) => {
    const date = addWallDays(today, offset);
    const when = offset === 0 ? "Heute" : offset === 1 ? "Morgen" : new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date);
    return getBirthdaysOn(birthdays, date).map((birthday) => ({ ...birthday, when }));
  });
}

/** Nach dem nächsten Geburtstag sortiert, für die Liste der Eltern. */
export function sortByNextBirthday(birthdays: Birthday[], now: Date) {
  const today = startOfWallDay(now);
  return birthdays
    .map((birthday) => {
      const thisYear = dateInYear(birthday, today.getUTCFullYear());
      const next = thisYear < today ? dateInYear(birthday, today.getUTCFullYear() + 1) : thisYear;
      return { ...birthday, next, title: birthdayTitle(birthday, next.getUTCFullYear()) };
    })
    .sort((a, b) => a.next.getTime() - b.next.getTime() || a.name.localeCompare(b.name, "de"));
}

export async function getBirthdays(familyId: string): Promise<Birthday[]> {
  const [members, others] = await Promise.all([
    db.familyMember.findMany({ where: { familyId, archivedAt: null, birthday: { not: null } }, select: { id: true, name: true, birthday: true }, orderBy: { createdAt: "asc" } }),
    db.birthday.findMany({ where: { familyId }, select: { id: true, name: true, day: true, month: true, year: true }, orderBy: { name: "asc" } }),
  ]);
  return [
    ...members.flatMap(({ id, name, birthday }) => birthday ? [{ id, name, day: birthday.getUTCDate(), month: birthday.getUTCMonth() + 1, year: birthday.getUTCFullYear(), fromProfile: true }] : []),
    ...others.map((other) => ({ ...other, fromProfile: false })),
  ];
}

const birthdaySchema = z.object({
  name: z.string().trim().min(2).max(60),
  day: z.coerce.number().int().min(1).max(31),
  month: z.coerce.number().int().min(1).max(12),
  year: z.preprocess((value) => value === "" || value === undefined || value === null ? null : value, z.coerce.number().int().min(1900).nullable()),
});

/** Ohne Jahr gilt auch der 29. Februar. Erfundene Tage und Geburten in der Zukunft gelten nicht. */
export function parseBirthdayInput(input: Record<string, unknown>, today = todayKey()) {
  const { success, data } = birthdaySchema.safeParse(input);
  if (!success) return null;
  const date = new Date(Date.UTC(data.year ?? 2000, data.month - 1, data.day));
  return date.getUTCMonth() === data.month - 1 && (data.year === null || date.toISOString().slice(0, 10) <= today) ? data : null;
}

/** Ohne `birthdayId` wird neu angelegt. */
export async function saveBirthday(birthdayId: string | null, formData: FormData) {
  const context = await requireFamilyAdmin();
  const data = parseBirthdayInput(Object.fromEntries(formData));
  if (!data) redirect("/app/calendar?error=invalid-birthday");
  if (birthdayId === null) await db.birthday.create({ data: { ...data, familyId: context.family.id } });
  else requireOneChanged(await db.birthday.updateMany({ where: { id: birthdayId, familyId: context.family.id }, data }), "/app/calendar");
}

export async function deleteBirthday(birthdayId: string) {
  const context = await requireFamilyAdmin();
  requireOneChanged(await db.birthday.deleteMany({ where: { id: birthdayId, familyId: context.family.id } }), "/app/calendar");
}
