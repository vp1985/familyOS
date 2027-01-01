import type { Prisma } from "@prisma/client";
import { getBirthdays, getBirthdaysOn, type Birthday } from "@/lib/birthdays";
import { db } from "@/lib/db";
import { addWallDays, startOfWallDay, wallNow } from "@/lib/local-time";
import { personPath } from "@/lib/people";
import { reachableUser, sendPush, type PushSender } from "@/lib/push";

/** Geburtstagserinnerungen für Eltern. Läuft mit den Terminerinnerungen alle fünf Minuten und erinnert nicht doppelt. */

/** Eine Woche vorher für das Geschenk und am Tag selbst. */
const DAYS_BEFORE = [7, 0];
const FROM_HOUR = 8;
const UNTIL_HOUR = 22;

export function birthdayReminderBody(date: Date, daysBefore: number) {
  if (daysBefore === 0) return "Heute ist Geburtstag.";
  return `In einer Woche, am ${new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date)}. Tippe für Geschenkideen.`;
}

export async function sendDueBirthdayReminders(now = new Date(), send?: PushSender, scope: Prisma.FamilyUserWhereInput = {}) {
  const wall = wallNow(now);
  const today = startOfWallDay(wall);
  const hour = wall.getUTCHours();
  if (hour < FROM_HOUR || hour >= UNTIL_HOUR) return 0;

  const parents = await db.familyUser.findMany({
    where: { AND: [scope], role: { in: ["owner", "admin"] }, childAccountEnabled: true, user: reachableUser("birthdays") },
    select: { familyId: true, userId: true, familyMemberId: true },
  });
  const byFamily = new Map<string, Birthday[]>();
  let sent = 0;
  for (const { familyId, userId, familyMemberId } of parents) {
    const birthdays = byFamily.get(familyId) ?? await getBirthdays(familyId);
    byFamily.set(familyId, birthdays);
    for (const daysBefore of DAYS_BEFORE) {
      const date = addWallDays(today, daysBefore);
      for (const birthday of getBirthdaysOn(birthdays, date)) {
        // Den eigenen Geburtstag kennt jeder selbst.
        if (birthday.id === familyMemberId) continue;
        // Erst vermerken, dann senden: Zwei gleichzeitige Läufe erinnern so nicht doppelt.
        const key = { birthdayId: birthday.id, userId, date, daysBefore };
        const { count } = await db.birthdayReminder.createMany({ data: [key], skipDuplicates: true });
        if (count === 0) continue;
        const result = await sendPush({ session: { userId } }, {
          title: `🎂 ${birthday.title}`,
          body: birthdayReminderBody(date, daysBefore),
          url: daysBefore === 0 ? `/app/calendar?view=day&date=${date.toISOString().slice(0, 10)}` : personPath(birthday.id),
          tag: `birthday-${birthday.id}`,
          // „Heute“ stimmt nur bis Mitternacht.
        }, send, Math.round((addWallDays(today, 1).getTime() - wall.getTime()) / 1000));
        if (result.sent > 0) sent += 1;
        // Kein Gerät erreicht: Der nächste Lauf versucht es bis 22 Uhr erneut.
        else await db.birthdayReminder.deleteMany({ where: key });
      }
    }
  }
  await db.birthdayReminder.deleteMany({ where: { date: { lt: addWallDays(today, -7) } } });
  return sent;
}
