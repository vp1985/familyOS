import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { endCurrentSession, getCurrentUser } from "@/lib/auth";
import { createSessionToken, hashSessionToken } from "@/lib/auth-utils";
import { eventCoversDay, eventTimeLabel, formatDayLabel } from "@/lib/calendar";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import { getBirthdays, getBirthdaysOn } from "@/lib/birthdays";
import { getNextHolidays } from "@/lib/holidays";
import { addWallDays, endOfWallDay, formatDue, fromWallTime, startOfWallDay, wallNow } from "@/lib/local-time";
import { mealDetail } from "@/lib/meal-planner";
import { requireOneChanged } from "@/lib/owned-record";
import { setFamilyShoppingItemChecked } from "@/lib/shopping";
import { getSchoolHolidayNotice } from "@/lib/school-holidays";
import { getSchoolOn, type SchoolEntry } from "@/lib/timetable";
import { completeOpenTask, refreshTaskSeries } from "@/lib/tasks";

/**
 * Familientafel für ein Gerät, das alle sehen. Es hat einen eigenen Schlüssel statt einer Anmeldung
 * und kommt damit nur an die Daten in `getBoardData`: ohne Geld, Punkte, Folgen und Notizen.
 */
const BOARD_COOKIE = "familyos_board";
const COOKIE_SECONDS = 400 * 24 * 60 * 60; // Mehr erlauben Browser nicht.
const SHOPPING_LIMIT = 12;

/** Wechselt mit jedem Serverstart. Die Tafel lädt sich dann neu, damit sie nach Updates nicht veraltet. */
const holder = globalThis as typeof globalThis & { familyosBoardServer?: string };
const serverId = (holder.familyosBoardServer ??= randomUUID());

export type BoardAccess = { familyId: string; userId: string; isDevice: boolean };

const activeManager = { role: { in: ["owner" as const, "admin" as const] }, childAccountEnabled: true };

export async function findBoardDevice(token: string | undefined, now = new Date()) {
  if (!token) return null;
  const device = await db.boardDevice.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { createdBy: { select: { familyUsers: { where: activeManager, select: { familyId: true } } } } },
  });
  // Verliert der freigebende Elternteil den Zugang, gilt auch seine Freigabe nicht mehr.
  if (!device || !device.createdBy.familyUsers.some((link) => link.familyId === device.familyId)) return null;
  if (now.getTime() - device.lastSeenAt.getTime() > 10 * 60_000) {
    await db.boardDevice.updateMany({ where: { id: device.id }, data: { lastSeenAt: now } });
  }
  return device;
}

export async function hasBoardDevice() {
  return Boolean(await findBoardDevice((await cookies()).get(BOARD_COOKIE)?.value));
}

/** Freigegebenes Gerät oder angemeldete Erwachsene. Kinder sehen am eigenen Gerät nur ihr eigenes Profil. */
export async function getBoardAccess(): Promise<BoardAccess | null> {
  const device = await findBoardDevice((await cookies()).get(BOARD_COOKIE)?.value);
  if (device) return { familyId: device.familyId, userId: device.createdByUserId, isDevice: true };
  const user = await getCurrentUser();
  const link = user?.familyUsers[0];
  return user && link && link.role !== "child" ? { familyId: link.familyId, userId: user.id, isDevice: false } : null;
}

const visibleTask = { planningEventId: null, member: { archivedAt: null } }; // Planungen können Überraschungen sein.

export async function getBoardData(familyId: string, instant = new Date()) {
  await refreshTaskSeries(familyId, wallNow(instant));
  const now = wallNow(instant);
  const today = startOfWallDay(now);
  const tomorrow = addWallDays(today, 1);
  const end = addWallDays(today, 2);
  const [family, members, tasks, finished, events, meals, shopping, shoppingCount, birthdays] = await Promise.all([
    db.family.findUniqueOrThrow({ where: { id: familyId }, select: { name: true, holidayState: true } }),
    db.familyMember.findMany({ where: { familyId, archivedAt: null }, orderBy: [{ role: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, icon: true } }),
    db.taskOccurrence.findMany({
      where: { familyId, ...visibleTask, status: { in: ["open", "in_progress"] }, OR: [{ dueAt: null }, { dueAt: { lte: endOfWallDay(now) } }] },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      select: { id: true, titleSnapshot: true, dueAt: true, familyMemberId: true },
    }),
    db.taskOccurrence.groupBy({ by: ["familyMemberId"], where: { familyId, ...visibleTask, status: { in: ["done", "confirmed"] }, doneAt: { gte: fromWallTime(today) } }, _count: true }),
    db.calendarEvent.findMany({
      where: { familyId, startsAt: { lt: end }, OR: [{ startsAt: { gte: today } }, { endsAt: { gt: today } }] },
      orderBy: [{ allDay: "desc" }, { startsAt: "asc" }],
      select: { id: true, title: true, startsAt: true, endsAt: true, allDay: true, familyMemberId: true, member: { select: { name: true, archivedAt: true } } },
    }),
    db.mealPlanEntry.findMany({ where: { familyId, plannedDate: { gte: today, lt: end } }, orderBy: [{ plannedDate: "asc" }, { mealKind: "asc" }], select: { id: true, dishName: true, mealKind: true, plannedDate: true, member: { select: { name: true } }, cook: { select: { name: true } } } }),
    db.shoppingItem.findMany({ where: { familyId, checkedAt: null }, orderBy: [{ createdAt: "asc" }, { name: "asc" }], take: SHOPPING_LIMIT, select: { id: true, name: true, quantity: true } }),
    db.shoppingItem.count({ where: { familyId, checkedAt: null } }),
    getBirthdays(familyId),
  ]);
  const shownEvents = events.filter((event) => !event.member?.archivedAt);
  const eventsOf = (day: Date, matches: (memberId: string | null) => boolean = () => true) => shownEvents
    .filter((event) => eventCoversDay(event, day) && matches(event.familyMemberId))
    .map((event) => ({ id: event.id, title: event.title, time: eventTimeLabel(event, day), person: event.member?.name ?? null }));
  const holidays = getNextHolidays(family.holidayState, today);
  const holidayEntry = (title: string | null) => title ? [{ id: "holiday", title, time: "Feiertag", person: null }] : [];
  const birthdayEntries = (day: Date) => getBirthdaysOn(birthdays, day).map(({ id, title }) => ({ id: `birthday-${id}`, title: `🎂 ${title}`, time: "Geburtstag", person: null }));
  const school = getSchoolHolidayNotice(family.holidayState, today);
  const [schoolToday, schoolTomorrow] = await Promise.all([today, tomorrow].map((day) => getSchoolOn(familyId, family.holidayState, day)));
  const lessons = (entry: SchoolEntry, title: string) => ({ id: `school-${entry.member.id}`, title, time: [`${entry.startTime}–${entry.endTime} Uhr`, entry.bring ? `🎒 ${entry.bring}` : null].filter(Boolean).join(" · "), person: null });
  const clock = now.toISOString().slice(11, 16);
  const schoolEntry = school ? [{ id: "school", title: school.title, time: school.detail, person: null }] : [];
  const mealsOf = (day: Date) => meals
    .filter((meal) => startOfWallDay(meal.plannedDate).getTime() === day.getTime())
    .map((meal) => ({ id: meal.id, title: meal.dishName, detail: mealDetail(meal) }));

  return {
    serverId,
    familyName: family.name,
    now: instant.getTime(),
    members: members.map((member) => ({
      ...member,
      events: [
        ...schoolToday.filter((entry) => entry.member.id === member.id && clock < entry.endTime).map((entry) => lessons(entry, "Schule")),
        ...eventsOf(today, (memberId) => memberId === member.id),
      ],
      tasks: tasks.filter((task) => task.familyMemberId === member.id).map((task) => ({
        id: task.id,
        title: task.titleSnapshot,
        // „Überfällig“ zählt ab dem Folgetag, wie im Aufgabenbereich.
        overdue: Boolean(task.dueAt && task.dueAt < today),
        due: !task.dueAt ? null : task.dueAt < today ? `seit ${formatDue(startOfWallDay(task.dueAt))}` : task.dueAt.getTime() === today.getTime() ? null : `bis ${task.dueAt.toISOString().slice(11, 16)} Uhr`,
      })),
      finished: finished.find((row) => row.familyMemberId === member.id)?._count ?? 0,
    })),
    shared: { events: [...holidayEntry(holidays.today), ...birthdayEntries(today), ...schoolEntry, ...eventsOf(today, (memberId) => memberId === null)], meals: mealsOf(today) },
    tomorrow: { label: formatDayLabel(tomorrow), events: [...holidayEntry(holidays.tomorrow), ...birthdayEntries(tomorrow), ...schoolTomorrow.map((entry) => lessons(entry, `Schule: ${entry.member.name}`)), ...eventsOf(tomorrow)], meals: mealsOf(tomorrow) },
    shopping: { items: shopping, count: shoppingCount },
  };
}

export type BoardData = Awaited<ReturnType<typeof getBoardData>>;

const boardCheckSchema = z.object({ kind: z.enum(["task", "shopping"]), id: z.string().min(1).max(64) });
export type BoardCheck = z.infer<typeof boardCheckSchema>;

export function parseBoardCheck(input: unknown) {
  return boardCheckSchema.safeParse(input).data ?? null;
}

/**
 * Hakt etwas ab. Wer an der Tafel tippt, ist unbekannt, deshalb gelten immer die engen Rechte der Betreuung:
 * Bestätigungen und Geld bleiben bei den Eltern, auch wenn gerade ein Elternteil angemeldet ist.
 */
export async function checkOnBoard(access: BoardAccess, check: BoardCheck) {
  if (check.kind === "task") return completeOpenTask({ familyId: access.familyId, userId: access.userId, role: "viewer" }, check.id, visibleTask);
  await setFamilyShoppingItemChecked(access.familyId, access.isDevice ? null : access.userId, check.id, true);
  return true;
}

export async function getBoardDevices(familyId: string) {
  return db.boardDevice.findMany({ where: { familyId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, lastSeenAt: true } });
}

/** Macht aus dem aktuellen Gerät eine Tafel. Es wird abgemeldet, sonst käme von dort jeder an alles. */
export async function releaseBoardDevice(formData: FormData) {
  const context = await requireFamilyAdmin();
  const name = z.string().trim().min(2).max(40).safeParse(formData.get("name"));
  if (!name.success) redirect("/app/settings?error=invalid-board-name");
  const cookieStore = await cookies();
  const previous = cookieStore.get(BOARD_COOKIE)?.value;
  const token = createSessionToken();
  await db.$transaction([
    db.boardDevice.deleteMany({ where: { familyId: context.family.id, tokenHash: previous ? hashSessionToken(previous) : "" } }),
    db.boardDevice.create({ data: { familyId: context.family.id, createdByUserId: context.user.id, name: name.data, tokenHash: hashSessionToken(token) } }),
  ]);
  cookieStore.set(BOARD_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: COOKIE_SECONDS });
  await endCurrentSession();
}

export async function deleteBoardDevice(deviceId: string) {
  const context = await requireFamilyAdmin();
  requireOneChanged(await db.boardDevice.deleteMany({ where: { id: deviceId, familyId: context.family.id } }), "/app/settings");
}
