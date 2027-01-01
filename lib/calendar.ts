import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { parseIcsCalendarEvents, type ImportedCalendarEvent } from "@/lib/ics";
import { parseCalendarFrequency } from "@/lib/calendar-recurrence";
import { createEvents, deleteFollowing, turnIntoSeries, updateFollowing } from "@/lib/calendar-series";
import { getVisibleRange, parseCalendarDate, type CalendarView } from "@/lib/calendar-view";
import { withHolidays } from "@/lib/holidays";
import { getBirthdays, sortByNextBirthday, withBirthdays } from "@/lib/birthdays";
import { outsideFamily } from "@/lib/people";
import { addWallDays, startOfWallDay, wallNow } from "@/lib/local-time";
import { fetchPublicText } from "@/lib/safe-fetch";

export { parseIcsCalendarEvents, type ImportedCalendarEvent };

const calendarEventInputSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  location: z.string().trim().optional(),
  familyMemberId: z.string().trim().optional(),
});

const calendarSourceInputSchema = z.object({
  name: z.string().trim().min(2),
  url: z.string().trim().url(),
  familyMemberId: z.string().trim().optional(),
});

type InvalidInput = { success: false };

export type CalendarEventLike = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt?: Date | null;
  allDay?: boolean;
};

function invalid(): InvalidInput {
  return { success: false };
}

export function isInvalidInput<T>(input: T | InvalidInput): input is InvalidInput {
  return typeof input === "object" && input !== null && "success" in input && input.success === false;
}

function parseUtcDateTime(date: string, time?: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = (time && time.length > 0 ? time : "00:00").split(":").map(Number);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hours > 23 || minutes > 59) return null;

  const value = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));
  if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return null;

  return value;
}

export function parseCalendarEventInput(input: {
  title?: string;
  description?: string;
  date?: string;
  time?: string;
  endDate?: string;
  endTime?: string;
  location?: string;
  familyMemberId?: string;
}) {
  const parsed = calendarEventInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  const startsAt = parseUtcDateTime(parsed.data.date, parsed.data.time);
  if (!startsAt) return invalid();

  const allDay = !parsed.data.time;
  let endsAt: Date | null = null;
  if (allDay) {
    if (parsed.data.endDate) {
      const lastDay = parseUtcDateTime(parsed.data.endDate);
      if (!lastDay || lastDay < startsAt) return invalid();
      // Wie bei iCal endet ein ganztägiger Termin am Beginn des Folgetags.
      endsAt = addWallDays(lastDay, 1);
    }
  } else if (parsed.data.endDate || parsed.data.endTime) {
    endsAt = parseUtcDateTime(parsed.data.endDate || parsed.data.date, parsed.data.endTime || parsed.data.time);
    if (!endsAt || endsAt < startsAt) return invalid();
  }

  const familyMemberId = parsed.data.familyMemberId?.trim() || null;

  return {
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    location: parsed.data.location ?? "",
    startsAt,
    endsAt,
    allDay,
    familyMemberId,
  };
}


/** Liest „Wiederholen“ und das Enddatum. null: Der Termin wiederholt sich nicht. */
export function parseRepeatInput(input: { frequency?: string; until?: string }, startsAt: Date) {
  if (!input.frequency) return null;
  const frequency = parseCalendarFrequency(input.frequency);
  if (!frequency) return invalid();
  if (!input.until) return { frequency, until: null };
  const until = parseCalendarDate(input.until);
  return until && until >= startOfWallDay(startsAt) ? { frequency, until } : invalid();
}

export function parseCalendarSourceInput(input: { name?: string; url?: string; familyMemberId?: string }) {
  const parsed = calendarSourceInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  const url = parsed.data.url;
  if (!url.startsWith("https://") && !url.startsWith("http://")) return invalid();

  return {
    name: parsed.data.name,
    url,
    familyMemberId: parsed.data.familyMemberId?.trim() || null,
  };
}

export function buildCalendarSyncPlan<T extends { syncEnabled: boolean; lastSyncedAt: Date | null }>(input: {
  sources: T[];
  now: Date;
  intervalMinutes: number;
}) {
  const staleBefore = input.now.getTime() - input.intervalMinutes * 60 * 1000;
  return input.sources.filter((source) => source.syncEnabled && (!source.lastSyncedAt || source.lastSyncedAt.getTime() <= staleBefore));
}

export function buildCalendarEventUpserts(input: {
  familyId: string;
  sourceId: string;
  familyMemberId: string | null;
  createdByUserId: string;
  importedEvents: ImportedCalendarEvent[];
}) {
  return input.importedEvents.map((event) => ({
    where: { sourceId_externalEventId: { sourceId: input.sourceId, externalEventId: event.externalEventId } },
    create: {
      familyId: input.familyId,
      familyMemberId: input.familyMemberId,
      sourceId: input.sourceId,
      externalEventId: event.externalEventId,
      title: event.title,
      description: event.description || null,
      location: event.location || null,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      allDay: event.allDay,
      createdByUserId: input.createdByUserId,
    },
    update: {
      familyMemberId: input.familyMemberId,
      title: event.title,
      description: event.description || null,
      location: event.location || null,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      allDay: event.allDay,
    },
  }));
}

export function getWeekRange(referenceDate = new Date()) {
  const start = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate(), 0, 0, 0, 0));
  const day = start.getUTCDay();
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  start.setUTCDate(start.getUTCDate() + offsetToMonday);

  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 7);

  return { start, end };
}

export function eventCoversDay(event: CalendarEventLike, dayStart: Date) {
  const dayEnd = addWallDays(dayStart, 1);
  if (event.startsAt >= dayEnd) return false;
  return event.startsAt >= dayStart || Boolean(event.endsAt && event.endsAt > dayStart);
}

export function eventTimeLabel(event: CalendarEventLike, dayStart?: Date) {
  if (event.allDay) return "ganztägig";
  const startsToday = !dayStart || event.startsAt >= dayStart;
  const endsToday = !dayStart || !event.endsAt || event.endsAt <= addWallDays(dayStart, 1);
  if (!startsToday && !endsToday) return "ganztägig";
  if (!startsToday) return `bis ${formatTime(event.endsAt!)}`;
  if (!event.endsAt || event.endsAt.getTime() === event.startsAt.getTime()) return formatTime(event.startsAt);
  return endsToday ? `${formatTime(event.startsAt)}–${formatTime(event.endsAt)}` : `ab ${formatTime(event.startsAt)}`;
}

export function formatDayLabel(date: Date) {
  const weekdays = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."];
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${weekdays[date.getUTCDay()]} ${day}.${month}.`;
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function formatTime(date: Date) {
  return `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
}

export function groupEventsByDay<T extends CalendarEventLike>(events: T[], start: Date, dayCount = 7) {
  return Array.from({ length: dayCount }).map((_, index) => {
    const date = addWallDays(start, index);
    const key = dayKey(date);

    return {
      date,
      key,
      label: formatDayLabel(date),
      events: events
        .filter((event) => eventCoversDay(event, date))
        .sort((a, b) => Number(b.allDay ?? false) - Number(a.allDay ?? false) || a.startsAt.getTime() - b.startsAt.getTime()),
    };
  });
}

/** Termine, die den Zeitraum berühren, auch wenn sie vorher begonnen haben. */
export const eventsBetween = ({ start, end }: { start: Date; end: Date }) => ({ startsAt: { lt: end }, OR: [{ startsAt: { gte: start } }, { endsAt: { gt: start } }] });

export async function getCalendarPageData(view: CalendarView, dateParam?: string) {
  const context = await requireEverydayContext();
  const date = parseCalendarDate(dateParam) ?? startOfWallDay(wallNow());
  const range = getVisibleRange(view, date);

  const [members, events, birthdays, sources, peopleWithoutBirthday] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    db.calendarEvent.findMany({
      where: { familyId: context.family.id, ...eventsBetween(range) },
      include: { member: true, source: { select: { name: true } }, series: { select: { frequency: true, until: true } }, planningEvent: { select: { id: true } } },
      orderBy: { startsAt: "asc" },
    }),
    getBirthdays(context.family.id),
    // Kalenderadressen enthalten geheime Schlüssel und sind nur für Eltern.
    context.canManage
      ? db.calendarSource.findMany({ where: { familyId: context.family.id }, include: { member: true }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
    context.canManage
      ? db.relationshipContact.findMany({ where: { familyId: context.family.id, ...outsideFamily, birthDay: null }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);

  return {
    context,
    members,
    sources,
    date,
    todayKey: dayKey(wallNow()),
    // Zum Bearbeiten nur für Eltern. Im Kalender stehen Geburtstage für alle.
    birthdays: context.canManage ? sortByNextBirthday(birthdays, wallNow()) : [],
    peopleWithoutBirthday,
    days: withBirthdays(withHolidays(groupEventsByDay(events, range.start, Math.round((range.end.getTime() - range.start.getTime()) / 86_400_000)), context.family.holidayState), birthdays),
  };
}

async function readCalendarEventForm(formData: FormData, familyId: string) {
  const parsed = parseCalendarEventInput({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    location: formData.get("location")?.toString(),
    date: formData.get("date")?.toString(),
    time: formData.get("time")?.toString(),
    endDate: formData.get("endDate")?.toString(),
    endTime: formData.get("endTime")?.toString(),
    familyMemberId: formData.get("familyMemberId")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect("/app/calendar?error=invalid-event");

  if (parsed.familyMemberId) {
    const member = await db.familyMember.findFirst({ where: { archivedAt: null, id: parsed.familyMemberId, familyId } });
    if (!member) redirect("/app/calendar?error=invalid-member");
  }
  return { ...parsed, description: parsed.description || null, location: parsed.location || null };
}

function readRepeatForm(formData: FormData, startsAt: Date) {
  const repeat = parseRepeatInput({ frequency: formData.get("frequency")?.toString(), until: formData.get("until")?.toString() }, startsAt);
  if (isInvalidInput(repeat)) redirect("/app/calendar?error=invalid-repeat");
  return repeat;
}

export async function createCalendarEvent(formData: FormData) {
  const context = await requireFamilyAdmin();
  const data = await readCalendarEventForm(formData, context.family.id);
  await createEvents({ familyId: context.family.id, createdByUserId: context.user.id }, data, readRepeatForm(formData, data.startsAt));
  return data.startsAt;
}

// Importierte Termine und Planungen werden an ihrer Quelle geändert, nicht hier.
const ownEvent = { sourceId: null, planningEvent: { is: null } };

export async function updateCalendarEvent(eventId: string, formData: FormData) {
  const context = await requireFamilyAdmin();
  const data = await readCalendarEventForm(formData, context.family.id);
  const event = await db.calendarEvent.findFirst({ where: { id: eventId, familyId: context.family.id, ...ownEvent }, select: { id: true, startsAt: true, seriesId: true } });
  if (!event) redirect("/app/calendar?error=invalid-event");
  const owner = { familyId: context.family.id, createdByUserId: context.user.id };
  const { id, startsAt, seriesId } = event;
  if (seriesId && formData.get("scope") === "following") {
    await updateFollowing({ id, startsAt, seriesId }, owner, data, readRepeatForm(formData, data.startsAt));
  } else {
    const repeat = seriesId ? null : readRepeatForm(formData, data.startsAt);
    if (repeat) await turnIntoSeries(event, owner, data, repeat);
    // Ein einzeln geänderter Termin gehört nicht mehr zur Serie, sonst würde die nächste Serienänderung ihn überschreiben.
    else await db.calendarEvent.update({ where: { id }, data: { ...data, seriesId: null } });
  }
  return data.startsAt;
}

export async function deleteCalendarEvent(eventId: string) {
  const context = await requireFamilyAdmin();
  await db.calendarEvent.deleteMany({ where: { id: eventId, familyId: context.family.id, ...ownEvent } });
}

export async function deleteFollowingCalendarEvents(eventId: string) {
  const context = await requireFamilyAdmin();
  const event = await db.calendarEvent.findFirst({ where: { id: eventId, familyId: context.family.id, ...ownEvent }, select: { startsAt: true, seriesId: true } });
  if (event?.seriesId) await deleteFollowing({ startsAt: event.startsAt, seriesId: event.seriesId });
}

/** Entfernt einen Kalender samt importierten Terminen. */
export async function deleteCalendarSource(sourceId: string) {
  const context = await requireFamilyAdmin();
  await db.calendarSource.deleteMany({ where: { id: sourceId, familyId: context.family.id } });
}

export async function syncCalendarSource(source: { id: string; familyId: string; familyMemberId: string | null; url: string; createdByUserId: string }) {
  const ics = await fetchPublicText(source.url);
  if (!ics.includes("BEGIN:VCALENDAR")) throw new Error("Die Adresse liefert keinen iCal-Kalender.");
  const importedEvents = parseIcsCalendarEvents(ics);
  const upserts = buildCalendarEventUpserts({
    familyId: source.familyId,
    sourceId: source.id,
    familyMemberId: source.familyMemberId,
    createdByUserId: source.createdByUserId,
    importedEvents,
  });

  await db.$transaction([
    // Im Quellkalender gelöschte Termine verschwinden auch hier.
    db.calendarEvent.deleteMany({
      where: { sourceId: source.id, externalEventId: { notIn: importedEvents.map((event) => event.externalEventId) } },
    }),
    ...upserts.map((upsert) => db.calendarEvent.upsert(upsert)),
    db.calendarSource.update({ where: { id: source.id }, data: { lastSyncedAt: new Date(), lastSyncError: null } }),
  ]);

  return importedEvents.length;
}

export async function syncDueCalendarSources(intervalMinutes = 60) {
  const sources = await db.calendarSource.findMany({ where: { syncEnabled: true } });
  const dueSources = buildCalendarSyncPlan({ sources, now: new Date(), intervalMinutes }) as unknown as Array<{ id: string; familyId: string; familyMemberId: string | null; url: string; createdByUserId: string }>;
  const results = [];

  for (const source of dueSources) {
    try {
      const importedCount = await syncCalendarSource(source);
      results.push({ sourceId: source.id, ok: true, importedCount });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import fehlgeschlagen";
      await db.calendarSource.update({ where: { id: source.id }, data: { lastSyncError: message } });
      results.push({ sourceId: source.id, ok: false, error: message });
    }
  }

  return results;
}

export async function createCalendarSource(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parseCalendarSourceInput({
    name: formData.get("name")?.toString(),
    url: formData.get("url")?.toString(),
    familyMemberId: formData.get("familyMemberId")?.toString(),
  });

  if (isInvalidInput(parsed)) redirect("/app/calendar?error=invalid-source");

  if (parsed.familyMemberId) {
    const member = await db.familyMember.findFirst({ where: { archivedAt: null, id: parsed.familyMemberId, familyId: context.family.id } });
    if (!member) redirect("/app/calendar?error=invalid-member");
  }

  const source = await db.calendarSource.create({
    data: {
      familyId: context.family.id,
      familyMemberId: parsed.familyMemberId,
      provider: "google_ical",
      name: parsed.name,
      url: parsed.url,
      createdByUserId: context.user.id,
    },
  });

  try {
    await syncCalendarSource(source);
  } catch (error) {
    await db.calendarSource.update({
      where: { id: source.id },
      data: { lastSyncError: error instanceof Error ? error.message : "Import fehlgeschlagen" },
    });
    redirect("/app/calendar?error=sync-failed");
  }
}

export async function syncCalendarSourceById(sourceId: string) {
  const context = await requireFamilyAdmin();
  const source = await db.calendarSource.findFirst({ where: { id: sourceId, familyId: context.family.id } });
  if (!source) redirect("/app/calendar?error=invalid-source");

  try {
    await syncCalendarSource(source);
  } catch (error) {
    await db.calendarSource.update({
      where: { id: source.id },
      data: { lastSyncError: error instanceof Error ? error.message : "Import fehlgeschlagen" },
    });
    redirect("/app/calendar?error=sync-failed");
  }
}
