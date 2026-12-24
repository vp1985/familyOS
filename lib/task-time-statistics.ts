import { db } from "@/lib/db";
import { describeTimeEntry, TaskTimeError, timeEntryInclude, type FamilyActor } from "@/lib/task-time-store";
import { isManagerRole } from "@/lib/family-access-policy";

export type DurationSummary = { count: number; medianMinutes: number; minMinutes: number; maxMinutes: number; suggestedMinutes: number };

/** Der Vorschlag ist der Median, auf volle 5 Minuten aufgerundet. Er wird nie automatisch übernommen. */
export function summarizeDurations(workedMs: number[]): DurationSummary | null {
  const sorted = workedMs.filter((value) => value > 0).sort((left, right) => left - right);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const minutes = (value: number) => Math.max(1, Math.round(value / 60_000));
  return { count: sorted.length, medianMinutes: minutes(median), minMinutes: minutes(sorted[0]), maxMinutes: minutes(sorted[sorted.length - 1]), suggestedMinutes: Math.ceil(median / 300_000) * 5 };
}

/** Etappen derselben Aufgabe zählen zusammen als eine Dauer. */
export function groupWorkedMs(entries: Array<{ childId: string; taskOccurrenceId: string; workedMs: number }>) {
  const perChild = new Map<string, Map<string, number>>();
  for (const entry of entries) {
    const occurrences = perChild.get(entry.childId) ?? new Map<string, number>();
    occurrences.set(entry.taskOccurrenceId, (occurrences.get(entry.taskOccurrenceId) ?? 0) + entry.workedMs);
    perChild.set(entry.childId, occurrences);
  }
  return new Map([...perChild].map(([childId, occurrences]) => [childId, [...occurrences.values()]]));
}

export async function getTemplateTimeStatistics(familyId: string, taskTemplateId: string) {
  const [entries, referenceRuns] = await Promise.all([
    db.taskTimeEntry.findMany({
      where: { familyId, status: "COMPLETED", reviewStatus: { in: ["APPROVED", "NOT_REQUIRED"] }, child: { role: "child" }, taskOccurrence: { taskTemplateId } },
      include: { ...timeEntryInclude, child: { select: { id: true, name: true } } },
    }),
    db.taskReferenceRun.findMany({ where: { familyId, taskTemplateId, endedAt: { not: null } } }),
  ]);
  const names = new Map(entries.map((entry) => [entry.childId, entry.child.name]));
  return {
    children: [...groupWorkedMs(entries.map((entry) => ({ ...entry, workedMs: describeTimeEntry(entry).workedMs })))]
      .flatMap(([childId, values]) => {
        const summary = summarizeDurations(values);
        return summary ? [{ childId, name: names.get(childId) ?? "", ...summary }] : [];
      }),
    reference: summarizeDurations(referenceRuns.map((run) => (run.endedAt?.getTime() ?? 0) - run.startedAt.getTime())),
  };
}

/** Übernimmt eine Schätzung bewusst in die Vorlage und in noch nicht begonnene Termine. */
export async function applyExpectedDuration(actor: FamilyActor, taskTemplateId: string, minutes: number) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new TaskTimeError("time-invalid");
  await db.$transaction(async (tx) => {
    const updated = await tx.taskTemplate.updateMany({ where: { id: taskTemplateId, familyId: actor.familyId }, data: { expectedChildDurationMinutes: minutes } });
    if (updated.count !== 1) throw new TaskTimeError("invalid-task");
    await tx.taskOccurrence.updateMany({ where: { taskTemplateId, familyId: actor.familyId, status: "open", timeEntries: { none: {} } }, data: { expectedChildDurationMinutes: minutes } });
  });
}
