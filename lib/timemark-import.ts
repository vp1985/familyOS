import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { addWallDays, startOfWallDay, toWallTime } from "@/lib/local-time";
import { createCompletedEntry, loadOccurrence, TaskTimeError, type FamilyActor } from "@/lib/task-time-store";
import { MAX_TIMEMARK_SESSIONS, parseTimeMarkSession, timeMarkPeriod } from "@/lib/timemark-format";

/**
 * Übernimmt abgeschlossene TimeMark-Sitzungen als Aufgabenzeit. Eltern laden sie selbst hoch;
 * FamilyOS greift nicht auf TimeMark zu und speichert keine Zugangsdaten.
 * TimeMark erzeugt nie Geld: Lohn und Freigabe laufen wie bei jeder anderen Zeit.
 */

const TASK_DAYS_BACK = 60;

export async function getTimeMarkImportData(actor: FamilyActor) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
  const today = startOfWallDay(toWallTime(new Date()));
  const [occurrences, receipts] = await Promise.all([
    db.taskOccurrence.findMany({
      where: {
        familyId: actor.familyId,
        status: { notIn: ["skipped", "missed"] },
        member: { archivedAt: null },
        OR: [{ dueAt: null }, { dueAt: { gte: addWallDays(today, -TASK_DAYS_BACK), lt: addWallDays(today, 8) } }],
      },
      select: { id: true, titleSnapshot: true, dueAt: true, member: { select: { name: true } } },
      orderBy: [{ dueAt: { sort: "desc", nulls: "first" } }, { titleSnapshot: "asc" }],
    }),
    db.timeMarkImportReceipt.findMany({ where: { familyId: actor.familyId }, select: { externalImportReference: true } }),
  ]);
  return { occurrences, importedIds: receipts.map((receipt) => receipt.externalImportReference) };
}

/** Übernimmt alles oder nichts. Schon bekannte Sitzungen werden übersprungen; gibt die Zahl der neuen Zeiten zurück. */
export async function importTimeMarkSessions(actor: FamilyActor, items: Array<{ taskOccurrenceId: string; session: unknown }>, now = new Date()) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
  if (items.length === 0) throw new TaskTimeError("timemark-empty");
  if (items.length > MAX_TIMEMARK_SESSIONS) throw new TaskTimeError("timemark-invalid");
  const sessions = items.map(({ taskOccurrenceId, session }) => {
    const parsed = parseTimeMarkSession(session, now);
    if (!parsed) throw new TaskTimeError("timemark-invalid");
    return { taskOccurrenceId, session: parsed };
  }).sort((a, b) => a.session.id.localeCompare(b.session.id)); // feste Reihenfolge gegen Verklemmungen

  return db.$transaction(async (tx) => {
    const created = [];
    for (const { session, taskOccurrenceId } of sessions) {
      const [receipt] = await tx.timeMarkImportReceipt.createManyAndReturn({
        data: [{ familyId: actor.familyId, externalImportReference: session.id, importedByUserId: actor.userId }],
        skipDuplicates: true,
      });
      if (receipt) created.push({ receipt, session, taskOccurrenceId });
    }
    for (const { receipt, session, taskOccurrenceId } of created.sort((a, b) => a.taskOccurrenceId.localeCompare(b.taskOccurrenceId))) {
      const occurrence = await loadOccurrence(tx, actor, taskOccurrenceId);
      await createCompletedEntry(tx, actor, occurrence, {
        source: "TIME_MARK_IMPORT",
        ...timeMarkPeriod(session),
        correctedWorkedSeconds: Math.round(session.state.elapsedMs / 1000),
        completionReason: session.name,
        timeMarkImportReceiptId: receipt.id,
        importReference: session.id,
      }, { type: "IMPORTED", occurredAt: now, reason: session.name });
    }
    if (created.length === 0) throw new TaskTimeError("timemark-duplicate");
    return created.length;
  });
}
