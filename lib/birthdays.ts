import { z } from "zod";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import { addWallDays, startOfWallDay, todayKey } from "@/lib/local-time";
import { requireOneChanged } from "@/lib/owned-record";
import { outsideFamily, saveToPerson } from "@/lib/people";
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
    db.relationshipContact.findMany({ where: { familyId, ...outsideFamily, birthDay: { not: null } }, select: { id: true, name: true, birthDay: true, birthMonth: true, birthYear: true }, orderBy: { name: "asc" } }),
  ]);
  return [
    ...members.flatMap(({ id, name, birthday }) => birthday ? [{ id, name, day: birthday.getUTCDate(), month: birthday.getUTCMonth() + 1, year: birthday.getUTCFullYear(), fromProfile: true }] : []),
    ...others.flatMap(({ id, name, birthDay: day, birthMonth: month, birthYear: year }) => day && month ? [{ id, name, day, month, year, fromProfile: false }] : []),
  ];
}

const birthdaySchema = z.object({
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

/** Für Formulare, in denen der Geburtstag freiwillig ist: leer heißt `null`, falsch heißt `undefined`. */
export function parseOptionalBirthday(input: Record<string, unknown>, today = todayKey()) {
  if (!input.day && !input.month && !input.year) return null;
  return parseBirthdayInput(input, today) ?? undefined;
}

export const birthdayColumns = (birthday: { day: number; month: number; year: number | null } | null) => ({ birthDay: birthday?.day ?? null, birthMonth: birthday?.month ?? null, birthYear: birthday?.year ?? null });

/** Ohne `contactId` wird die Person im Formular gewählt oder neu angelegt. */
export async function saveBirthday(contactId: string | null, formData: FormData) {
  const context = await requireFamilyAdmin();
  const birthday = parseBirthdayInput(Object.fromEntries(formData));
  if (!birthday) redirect("/app/calendar?error=invalid-birthday");
  if (contactId === null) await saveToPerson(context, formData, { birthDay: birthday.day, birthMonth: birthday.month, birthYear: birthday.year }, "/app/calendar");
  else await updateBirthday(context.family.id, contactId, birthday);
}

/** Die Person selbst bleibt unter „Beziehungen“. */
export async function deleteBirthday(contactId: string) {
  const context = await requireFamilyAdmin();
  await updateBirthday(context.family.id, contactId, null);
}

async function updateBirthday(familyId: string, contactId: string, birthday: Parameters<typeof birthdayColumns>[0]) {
  requireOneChanged(await db.relationshipContact.updateMany({ where: { id: contactId, familyId, ...outsideFamily }, data: birthdayColumns(birthday) }), "/app/calendar");
}
