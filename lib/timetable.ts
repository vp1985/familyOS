import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { isHolidayBreak } from "@/lib/holidays";
import { addWallDays, startOfWallDay, wallNow } from "@/lib/local-time";
import { parseTimetable, type SchoolDayInput } from "@/lib/timetable-input";

const activeChild = { role: "child" as const, archivedAt: null };

/** Kinder bekommen nur ihren eigenen Plan, Eltern und Betreuung alle. */
export async function getTimetablePageData() {
  const context = await requireEverydayContext();
  const children = await db.familyMember.findMany({
    where: { familyId: context.family.id, ...activeChild, ...(context.childMemberId ? { id: context.childMemberId } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, icon: true, schoolDays: { orderBy: { weekday: "asc" } } },
  });
  return { context, children };
}

/** Ersetzt die ganze Woche eines Kindes. */
export async function saveTimetable(memberId: string, formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parseTimetable(formData);
  if ("error" in parsed) redirect("/app/timetable?error=invalid-timetable");
  if (!await replaceTimetable(context.family.id, memberId, parsed.days)) redirect("/app/timetable?error=invalid-member");
}

/** Ohne eigene Rechteprüfung, siehe `saveTimetable`. */
export async function replaceTimetable(familyId: string, memberId: string, days: SchoolDayInput[]) {
  return db.$transaction(async (tx) => {
    // Die Sperre ordnet zwei gleichzeitige Speichervorgänge nacheinander.
    await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${memberId} FOR UPDATE`;
    const member = await tx.familyMember.findFirst({ where: { id: memberId, familyId, ...activeChild }, select: { id: true } });
    if (!member) return false;
    await tx.schoolDay.deleteMany({ where: { familyMemberId: memberId } });
    await tx.schoolDay.createMany({ data: days.map((day) => ({ ...day, familyId, familyMemberId: memberId })) });
    return true;
  });
}

/** Schule an einem Wandtag, an Feiertagen und in den Ferien keine. */
export async function getSchoolOn(familyId: string, holidayState: string | null, day: Date, memberId?: string) {
  if (isHolidayBreak(holidayState, day)) return [];
  const rows = await db.schoolDay.findMany({
    where: { familyId, weekday: day.getUTCDay(), member: activeChild, ...(memberId ? { familyMemberId: memberId } : {}) },
    orderBy: { member: { createdAt: "asc" } },
    include: { member: { select: { id: true, name: true, icon: true } } },
  });
  return rows.map(({ member, startTime, endTime, subjects, bring }) => ({ member, startTime, endTime, subjects, bring }));
}
export type SchoolEntry = Awaited<ReturnType<typeof getSchoolOn>>[number];

/** Je Kind der heutige Schultag, nach Schulschluss der morgige. */
export async function getNextSchool(familyId: string, holidayState: string | null, memberId?: string, now = wallNow()) {
  const today = startOfWallDay(now);
  const clock = now.toISOString().slice(11, 16);
  const [current, next] = await Promise.all([today, addWallDays(today, 1)].map((day) => getSchoolOn(familyId, holidayState, day, memberId)));
  const running = current.filter((entry) => clock < entry.endTime).map((entry) => ({ ...entry, when: "heute" }));
  return [...running, ...next.filter((entry) => !running.some(({ member }) => member.id === entry.member.id)).map((entry) => ({ ...entry, when: "morgen" }))];
}
export type NextSchool = Awaited<ReturnType<typeof getNextSchool>>;
