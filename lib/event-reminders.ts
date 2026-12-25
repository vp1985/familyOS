import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addWallDays, fromWallTime, startOfWallDay, wallNow } from "@/lib/local-time";
import { sendPush, type PushSender } from "@/lib/push";

/** Terminerinnerungen. Läuft alle fünf Minuten über `npm run reminders:send`; mehrfaches Ausführen erinnert nicht doppelt. */

export const reminderOptions = [
  { minutes: 15, label: "15 Minuten vorher" },
  { minutes: 30, label: "30 Minuten vorher" },
  { minutes: 60, label: "1 Stunde vorher" },
  { minutes: 120, label: "2 Stunden vorher" },
  { minutes: 1440, label: "1 Tag vorher" },
];

const MINUTE = 60_000;
/** Abstand der Läufe: lieber bis zu fünf Minuten zu früh als zu spät. */
const RUN_MINUTES = 5;
// Nach 22 Uhr stört ein Hinweis auf morgen mehr, als er hilft.
const ALL_DAY_FROM_HOUR = 18;
const ALL_DAY_UNTIL_HOUR = 22;

/** Ab wann (Wandzeit) erinnert wird. */
export function reminderTime(event: { startsAt: Date; allDay: boolean }, reminderMinutes: number) {
  if (!event.allDay) return new Date(event.startsAt.getTime() - (reminderMinutes + RUN_MINUTES) * MINUTE);
  return new Date(addWallDays(startOfWallDay(event.startsAt), -1).getTime() + ALL_DAY_FROM_HOUR * 60 * MINUTE);
}

export function reminderBody(event: { startsAt: Date; allDay: boolean; member: { name: string } | null }, wall: Date) {
  const days = Math.round((startOfWallDay(event.startsAt).getTime() - startOfWallDay(wall).getTime()) / (24 * 60 * MINUTE));
  const day = days === 0 ? "Heute" : days === 1 ? "Morgen" : "Übermorgen";
  const time = event.allDay ? `${day}, ganztägig` : `${day} um ${event.startsAt.toISOString().slice(11, 16)} Uhr`;
  return `${time} · ${event.member?.name ?? "Familie"}`;
}

function dueEvents(wall: Date, reminderMinutes: number): Prisma.CalendarEventWhereInput[] {
  const hour = wall.getUTCHours();
  const timed = { allDay: false, startsAt: { gt: wall, lte: new Date(wall.getTime() + (reminderMinutes + RUN_MINUTES) * MINUTE) } };
  const tomorrow = addWallDays(startOfWallDay(wall), 1);
  return hour >= ALL_DAY_FROM_HOUR && hour < ALL_DAY_UNTIL_HOUR
    ? [timed, { allDay: true, startsAt: { gte: tomorrow, lt: addWallDays(tomorrow, 1) } }]
    : [timed];
}

export async function sendDueEventReminders(now = new Date(), send?: PushSender, scope: Prisma.FamilyUserWhereInput = {}) {
  const wall = wallNow(now);
  const people = await db.familyUser.findMany({
    where: {
      AND: [scope],
      childAccountEnabled: true,
      OR: [{ role: { in: ["owner", "admin"] } }, { role: "child", member: { archivedAt: null } }],
      user: { NOT: { mutedPushKinds: { has: "events" } }, sessions: { some: { expiresAt: { gt: new Date() }, pushDevice: { isNot: null } } } },
    },
    select: { familyId: true, role: true, familyMemberId: true, user: { select: { id: true, reminderMinutes: true } } },
  });

  let sent = 0;
  for (const { familyId, role, familyMemberId, user } of people) {
    const events = await db.calendarEvent.findMany({
      where: {
        familyId,
        AND: [
          { OR: dueEvents(wall, user.reminderMinutes) },
          // Kinder werden nicht an Termine von Eltern und Geschwistern erinnert.
          role === "child" ? { OR: [{ familyMemberId }, { familyMemberId: null }] } : {},
        ],
      },
      include: { member: { select: { name: true } } },
      orderBy: { startsAt: "asc" },
    });
    for (const event of events) {
      // Wer einen Termin kurz vorher selbst einträgt, weiß davon.
      const enteredLate = event.createdAt > fromWallTime(reminderTime(event, user.reminderMinutes));
      if (enteredLate && !event.sourceId && event.createdByUserId === user.id) continue;

      // Erst vermerken, dann senden: Zwei gleichzeitige Läufe erinnern so nicht doppelt.
      const key = { eventId: event.id, userId: user.id, startsAt: event.startsAt };
      const { count } = await db.eventReminder.createMany({ data: [key], skipDuplicates: true });
      if (count === 0) continue;
      const result = await sendPush({ session: { userId: user.id } }, {
        title: event.title,
        body: reminderBody(event, wall),
        url: `/app/calendar?week=${event.startsAt.toISOString().slice(0, 10)}&event=${event.id}`,
        tag: `event-${event.id}`,
        // Ein Gerät, das bis zum Beginn nicht erreichbar war, braucht die Erinnerung nicht mehr.
      }, send, Math.max(60, Math.round((event.startsAt.getTime() - wall.getTime()) / 1000)));
      if (result.sent > 0) sent += 1;
      // Kein Gerät erreicht: Der nächste Lauf versucht es bis zum Beginn erneut.
      else await db.eventReminder.deleteMany({ where: key });
    }
  }
  await db.eventReminder.deleteMany({ where: { startsAt: { lt: addWallDays(wall, -7) } } });
  return sent;
}
