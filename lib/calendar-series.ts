import type { CalendarFrequency, CalendarSeries, Prisma } from "@prisma/client";
import { recurrenceStarts } from "@/lib/calendar-recurrence";
import { db } from "@/lib/db";
import { addWallDays, startOfWallDay, wallNow } from "@/lib/local-time";

/**
 * Wiederkehrende Termine. Jeder Termin einer Serie ist ein eigener Eintrag, damit Startseite, Tafel und
 * Erinnerungen nichts von Serien wissen müssen. `filledUntil` sagt, bis zu welchem Tag die Serie eingetragen ist.
 * Davor wird nie etwas nachgetragen, so bleiben einzeln gelöschte Termine gelöscht.
 */

export type EventData = {
  title: string;
  description: string | null;
  location: string | null;
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
  familyMemberId: string | null;
};
/** `until` ist der letzte mögliche Tag, ohne Angabe läuft die Serie weiter. */
export type Repeat = { frequency: CalendarFrequency; until: Date | null };
type Owner = { familyId: string; createdByUserId: string };

// Das ganze nächste Jahr ist damit immer im Kalender zu sehen.
const DAYS_AHEAD = 800;
const DAYS_BACK = 400;

const horizon = (now: Date) => addWallDays(startOfWallDay(wallNow(now)), DAYS_AHEAD);
const dayAfter = (date: Date) => addWallDays(startOfWallDay(date), 1);
const earlier = (left: Date, right: Date) => left < right ? left : right;

/** Trägt die Termine von `filledUntil` bis zum Ende oder Horizont ein. Meldet, wie viele dazukamen. */
async function fillSeries(tx: Prisma.TransactionClient, series: CalendarSeries, now: Date) {
  const to = series.until ? earlier(dayAfter(series.until), horizon(now)) : horizon(now);
  if (to <= series.filledUntil) return 0;
  // Greift nur, wenn die Serie inzwischen niemand geändert oder beendet hat.
  const { count } = await tx.calendarSeries.updateMany({
    where: { id: series.id, updatedAt: series.updatedAt, filledUntil: series.filledUntil },
    data: { filledUntil: to },
  });
  if (count === 0) return 0;
  const duration = series.endsAt ? series.endsAt.getTime() - series.startsAt.getTime() : null;
  const created = await tx.calendarEvent.createMany({
    data: recurrenceStarts(series.startsAt, series.frequency, series.filledUntil, to).map((startsAt) => ({
      familyId: series.familyId,
      familyMemberId: series.familyMemberId,
      createdByUserId: series.createdByUserId,
      seriesId: series.id,
      title: series.title,
      description: series.description,
      location: series.location,
      startsAt,
      endsAt: duration === null ? null : new Date(startsAt.getTime() + duration),
      allDay: series.allDay,
    })),
    skipDuplicates: true,
  });
  return created.count;
}

async function startSeries(tx: Prisma.TransactionClient, owner: Owner, data: EventData, repeat: Repeat, now: Date) {
  const oldest = addWallDays(startOfWallDay(wallNow(now)), -DAYS_BACK);
  const firstDay = startOfWallDay(data.startsAt);
  const series = await tx.calendarSeries.create({
    data: { ...owner, ...data, ...repeat, filledUntil: firstDay > oldest ? firstDay : oldest },
  });
  await fillSeries(tx, series, now);
}

export async function createEvents(owner: Owner, data: EventData, repeat: Repeat | null, now = new Date()) {
  if (!repeat) await db.calendarEvent.create({ data: { ...owner, ...data } });
  else await db.$transaction((tx) => startSeries(tx, owner, data, repeat, now));
}

/** Beendet eine Serie vor `day`. Zuerst die Serie ändern: Das hält ein gleichzeitiges Verlängern auf. */
async function endSeriesBefore(tx: Prisma.TransactionClient, seriesId: string, day: Date) {
  await tx.calendarSeries.update({ where: { id: seriesId }, data: { until: addWallDays(day, -1), filledUntil: day } });
  await tx.calendarEvent.deleteMany({ where: { seriesId, startsAt: { gte: day } } });
  await tx.calendarSeries.deleteMany({ where: { id: seriesId, events: { none: {} } } });
}

/** Aus einem einzelnen Termin wird eine Serie. */
export async function turnIntoSeries(event: { id: string }, owner: Owner, data: EventData, repeat: Repeat, now = new Date()) {
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.delete({ where: { id: event.id } });
    await startSeries(tx, owner, data, repeat, now);
  });
}

/** Ändert einen Termin seiner Serie und alle danach. Frühere bleiben, wie sie waren. */
export async function updateFollowing(event: { id: string; startsAt: Date; seriesId: string }, owner: Owner, data: EventData, repeat: Repeat | null, now = new Date()) {
  const day = startOfWallDay(event.startsAt);
  await db.$transaction(async (tx) => {
    const series = await tx.calendarSeries.findUniqueOrThrow({ where: { id: event.seriesId } });
    const sameDays = repeat?.frequency === series.frequency && startOfWallDay(data.startsAt).getTime() === day.getTime();
    if (!repeat || !sameDays) {
      await endSeriesBefore(tx, series.id, day);
      if (repeat) await startSeries(tx, owner, data, repeat, now);
      else await tx.calendarEvent.create({ data: { ...owner, ...data } });
      return;
    }

    // Gleiche Tage: Die Einträge bleiben bestehen, damit ausgefallene Termine nicht zurückkommen.
    const timeOfDay = data.startsAt.getTime() - day.getTime();
    const duration = data.endsAt ? data.endsAt.getTime() - data.startsAt.getTime() : null;
    const firstStart = new Date(startOfWallDay(series.startsAt).getTime() + timeOfDay);
    const { title, description, location, allDay, familyMemberId } = data;
    const details = { title, description, location, allDay, familyMemberId };
    const updated = await tx.calendarSeries.update({
      where: { id: series.id },
      data: {
        ...details,
        until: repeat.until,
        startsAt: firstStart,
        endsAt: duration === null ? null : new Date(firstStart.getTime() + duration),
        ...(repeat.until ? { filledUntil: earlier(series.filledUntil, dayAfter(repeat.until)) } : {}),
      },
    });
    if (repeat.until) await tx.calendarEvent.deleteMany({ where: { seriesId: series.id, startsAt: { gte: dayAfter(repeat.until) } } });
    const following = { seriesId: series.id, startsAt: { gte: day } };
    await tx.calendarEvent.updateMany({ where: following, data: details });
    await tx.$executeRaw`
      UPDATE "CalendarEvent"
      SET "startsAt" = date_trunc('day', "startsAt") + ${timeOfDay}::float8 * interval '1 millisecond',
          "endsAt" = date_trunc('day', "startsAt") + ${duration === null ? null : timeOfDay + duration}::float8 * interval '1 millisecond'
      WHERE "seriesId" = ${series.id} AND "startsAt" >= ${day.toISOString().slice(0, 10)}::timestamp`;
    await fillSeries(tx, updated, now);
  });
}

export async function deleteFollowing(event: { startsAt: Date; seriesId: string }) {
  await db.$transaction((tx) => endSeriesBefore(tx, event.seriesId, startOfWallDay(event.startsAt)));
}

/** Verlängert laufende Serien. Läuft mit dem Kalenderabgleich; mehrfaches Ausführen trägt nichts doppelt ein. */
export async function extendCalendarSeries(now = new Date(), scope: Prisma.CalendarSeriesWhereInput = {}) {
  const due = await db.calendarSeries.findMany({
    where: { AND: [scope], filledUntil: { lt: horizon(now) }, OR: [{ until: null }, { until: { gte: db.calendarSeries.fields.filledUntil } }] },
  });
  let created = 0;
  for (const series of due) created += await db.$transaction((tx) => fillSeries(tx, series, now));
  return created;
}
