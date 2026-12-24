import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { compensationOf, initialReviewStatus, TaskTimeError, type FamilyActor } from "@/lib/task-time-store";

/**
 * Vorbereiteter Import abgeschlossener TimeMark-Sitzungen, Vertrag Version 1
 * (.hermes/plans/references/timemark-familyos-import-contract-v1.md).
 * Abgeschaltet, bis TimeMark Anmeldung und Export anbietet. Es gibt keinen Netzwerkzugriff und keine Zugangsdaten.
 */
export const TIME_MARK_IMPORT_ENABLED = false;

const DAY_MS = 24 * 60 * 60 * 1000;

const sessionSchema = z.object({
  schemaVersion: z.literal(1),
  sessionId: z.string().trim().min(1).max(200),
  ownerExternalUserId: z.string().trim().min(1).max(200),
  kind: z.enum(["STOPWATCH", "COUNTDOWN", "INTERVAL", "CHESS"]),
  status: z.literal("COMPLETED"),
  startedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  endedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  workedDurationMs: z.number().int().min(0),
  label: z.string().trim().max(200).optional(),
  timeline: z.array(z.unknown()).max(5000),
});

export type TimeMarkCompletedSessionV1 = z.infer<typeof sessionSchema>;

/** Gibt null zurück, wenn die Sitzung nicht abgeschlossen oder nicht plausibel ist. Unbekannte Felder (z. B. Geld) werden verworfen. */
export function parseTimeMarkSession(input: unknown, now = new Date()): TimeMarkCompletedSessionV1 | null {
  const parsed = sessionSchema.safeParse(input);
  if (!parsed.success) return null;
  const span = parsed.data.endedAt.getTime() - parsed.data.startedAt.getTime();
  if (span < 0 || span > DAY_MS || parsed.data.workedDurationMs > span || parsed.data.endedAt > now) return null;
  return parsed.data;
}

/** Legt eine zu prüfende Zeit an. Freigabe und Gutschrift bleiben beim normalen Ablauf der Eltern. */
export async function importTimeMarkSession(actor: FamilyActor, taskOccurrenceId: string | null, input: unknown) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
  const session = parseTimeMarkSession(input);
  if (!session) throw new TaskTimeError("timemark-invalid");
  if (!taskOccurrenceId) throw new TaskTimeError("invalid-task");

  const link = await db.timeMarkUserLink.findUnique({ where: { familyId_externalUserReference: { familyId: actor.familyId, externalUserReference: session.ownerExternalUserId } } });
  if (!link) throw new TaskTimeError("timemark-owner");
  const occurrence = await db.taskOccurrence.findFirst({ where: { id: taskOccurrenceId, familyId: actor.familyId, familyMemberId: link.familyMemberId }, include: { member: { select: { role: true } } } });
  if (!occurrence) throw new TaskTimeError("invalid-task");

  const receiptKey = { timeMarkUserLinkId_externalImportReference: { timeMarkUserLinkId: link.id, externalImportReference: session.sessionId } };
  const findImported = async () => (await db.timeMarkImportReceipt.findUnique({ where: receiptKey, include: { taskTimeEntries: true } }))?.taskTimeEntries[0];
  const existing = await findImported();
  if (existing) return { taskTimeEntryId: existing.id, created: false };

  const paid = occurrence.member.role === "child";
  const compensation = compensationOf(occurrence);
  try {
    return await db.$transaction(async (tx) => {
      const receipt = await tx.timeMarkImportReceipt.create({ data: { familyId: actor.familyId, timeMarkUserLinkId: link.id, externalImportReference: session.sessionId, importedByUserId: actor.userId } });
      const snapshot = { payMode: paid ? compensation.mode : "NONE" as const, unpaidTimeRequiresApproval: true };
      const entry = await tx.taskTimeEntry.create({
        data: {
          familyId: actor.familyId,
          taskOccurrenceId: occurrence.id,
          childId: occurrence.familyMemberId,
          createdByUserId: actor.userId,
          source: "TIME_MARK_IMPORT",
          status: "COMPLETED",
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          correctedWorkedSeconds: Math.round(session.workedDurationMs / 1000),
          ...snapshot,
          fixedAmountCents: paid ? occurrence.fixedAmountCents : null,
          hourlyRateCents: paid ? occurrence.hourlyRateCents : null,
          expectedChildDurationMinutes: occurrence.expectedChildDurationMinutes,
          timerWarningMinutes: occurrence.timerWarningMinutes,
          reviewStatus: initialReviewStatus(snapshot),
          completionReason: session.label || null,
          timeMarkImportReceiptId: receipt.id,
          importReference: session.sessionId,
        },
      });
      await tx.taskTimeEvent.create({ data: { familyId: actor.familyId, taskTimeEntryId: entry.id, type: "IMPORTED", actorUserId: actor.userId, reason: session.label || null } });
      return { taskTimeEntryId: entry.id, created: true };
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const imported = await findImported();
    if (!imported) throw error;
    return { taskTimeEntryId: imported.id, created: false };
  }
}
