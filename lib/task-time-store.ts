import { Prisma, type TaskTimeEventType, type TaskTimeReviewStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { isManagerRole, type FamilyAccessRole } from "@/lib/family-access-policy";
import { addWallDays, fromWallTime, parseLocalDateTime, startOfWallDay, toWallTime } from "@/lib/local-time";
import { canApplyTaskTimeAction, elapsedWorkedMs, expectedAmountCents, isTimerWarningReached, type TaskCompensationConfig, type TaskTimeAction, type TaskWorkEntry } from "@/lib/task-time";

/**
 * Speichert Aufgabenzeiten. Dauer und Betrag entstehen immer auf dem Server aus gespeicherten Zeitpunkten.
 * Geld fließt erst mit der Freigabe durch Eltern, und zwar aufs Arbeitskonto (lib/work-account.ts).
 */

export type FamilyActor = { familyId: string; userId: string; role: FamilyAccessRole; childMemberId: string | null };

/** Fehler mit Code für die Hinweiszeile (lib/notices.ts). */
export class TaskTimeError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export const timeEntryInclude = { pauses: { orderBy: { startedAt: "asc" as const } } };
export type StoredTimeEntry = Prisma.TaskTimeEntryGetPayload<{ include: typeof timeEntryInclude }>;

const MAX_MANUAL_MINUTES = 24 * 60;

export function compensationOf(source: Pick<StoredTimeEntry, "payMode" | "fixedAmountCents" | "hourlyRateCents" | "expectedChildDurationMinutes" | "timerWarningMinutes">): TaskCompensationConfig {
  const common = { expectedChildDurationMinutes: source.expectedChildDurationMinutes, timerWarningMinutes: source.timerWarningMinutes };
  if (source.payMode === "FIXED_AMOUNT" && source.fixedAmountCents) return { mode: "FIXED_AMOUNT", fixedAmountCents: source.fixedAmountCents, ...common };
  if (source.payMode === "HOURLY_RATE" && source.hourlyRateCents) return { mode: "HOURLY_RATE", hourlyRateCents: source.hourlyRateCents, ...common };
  return { mode: "NONE", ...common };
}

function toWorkEntry(entry: StoredTimeEntry): TaskWorkEntry {
  const base = { id: entry.id, taskOccurrenceId: entry.taskOccurrenceId, source: entry.source === "TIMER" ? "TIMER" as const : "MANUAL" as const, compensationConfig: compensationOf(entry) };
  if (entry.correctedWorkedSeconds !== null && entry.status === "COMPLETED") {
    return { ...base, status: "COMPLETED", startedAt: new Date(0), endedAt: new Date(entry.correctedWorkedSeconds * 1000), pauses: [] };
  }
  return { ...base, status: entry.status, startedAt: entry.startedAt, endedAt: entry.endedAt, pauses: entry.pauses };
}

export function describeTimeEntry(entry: StoredTimeEntry, now = new Date()) {
  const workEntry = toWorkEntry(entry);
  const workedMs = elapsedWorkedMs(workEntry, now);
  return { workedMs, amountCents: workedMs > 0 ? expectedAmountCents(workEntry, now) : 0, warningReached: isTimerWarningReached(workEntry, now) };
}

export function initialReviewStatus(entry: Pick<StoredTimeEntry, "payMode" | "unpaidTimeRequiresApproval">): TaskTimeReviewStatus {
  return entry.payMode !== "NONE" || entry.unpaidTimeRequiresApproval ? "PENDING" : "NOT_REQUIRED";
}

function requireReason(reason: string | null | undefined) {
  const text = reason?.trim() ?? "";
  if (text.length < 3) throw new TaskTimeError("time-reason");
  return text.slice(0, 500);
}

function requireManager(actor: FamilyActor) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
}

/** Kinder erreichen nur eigene Aufgaben, Betreuer keine Zeiten. */
function ownScope(actor: FamilyActor) {
  if (isManagerRole(actor.role)) return {};
  if (actor.role === "child" && actor.childMemberId) return { childId: actor.childMemberId };
  throw new TaskTimeError("time-forbidden");
}

async function lockEntry(tx: Prisma.TransactionClient, actor: FamilyActor, entryId: string) {
  const scope = ownScope(actor);
  await tx.$queryRaw`SELECT "id" FROM "TaskTimeEntry" WHERE "id" = ${entryId} AND "familyId" = ${actor.familyId} FOR UPDATE`;
  const entry = await tx.taskTimeEntry.findFirst({ where: { id: entryId, familyId: actor.familyId, ...scope }, include: timeEntryInclude });
  if (!entry) throw new TaskTimeError("time-not-found");
  return entry;
}

function logEvent(tx: Prisma.TransactionClient, entry: { id: string; familyId: string }, type: TaskTimeEventType, actorUserId: string | null, occurredAt: Date, reason?: string | null) {
  return tx.taskTimeEvent.create({ data: { familyId: entry.familyId, taskTimeEntryId: entry.id, type, actorUserId, occurredAt, reason: reason ?? null } });
}

export async function loadOccurrence(tx: Prisma.TransactionClient, actor: FamilyActor, occurrenceId: string) {
  const scope = ownScope(actor);
  await tx.$queryRaw`SELECT "id" FROM "TaskOccurrence" WHERE "id" = ${occurrenceId} FOR UPDATE`;
  const occurrence = await tx.taskOccurrence.findFirst({
    where: { id: occurrenceId, familyId: actor.familyId, member: { archivedAt: null }, ...(scope.childId ? { familyMemberId: scope.childId } : {}) },
    include: { member: { select: { role: true } } },
  });
  if (!occurrence) throw new TaskTimeError("invalid-task");
  return occurrence;
}

/** Legt eine schon beendete Zeit an. Bezahlte Zeit wartet danach auf die Freigabe. */
export async function createCompletedEntry(
  tx: Prisma.TransactionClient,
  actor: FamilyActor,
  occurrence: Awaited<ReturnType<typeof loadOccurrence>>,
  data: Pick<Prisma.TaskTimeEntryUncheckedCreateInput, "source" | "startedAt" | "endedAt" | "completionReason" | "correctedWorkedSeconds" | "timeMarkImportReceiptId" | "importReference">,
  event: { type: TaskTimeEventType; occurredAt: Date; reason: string },
) {
  if (occurrence.status === "skipped" || occurrence.status === "missed") throw new TaskTimeError("time-task-closed");
  const snapshot = entrySnapshot(occurrence);
  const entry = await tx.taskTimeEntry.create({
    data: { ...snapshot, ...data, createdByUserId: actor.userId, status: "COMPLETED", reviewStatus: initialReviewStatus(snapshot) },
  });
  await logEvent(tx, entry, event.type, actor.userId, event.occurredAt, event.reason);
  return entry.id;
}

/** Der Lohn wird beim Start festgeschrieben. Nur Kinder werden bezahlt. */
function entrySnapshot(occurrence: Awaited<ReturnType<typeof loadOccurrence>>) {
  const paid = occurrence.member.role === "child";
  return {
    familyId: occurrence.familyId,
    taskOccurrenceId: occurrence.id,
    childId: occurrence.familyMemberId,
    payMode: paid ? occurrence.payMode : "NONE" as const,
    fixedAmountCents: paid ? occurrence.fixedAmountCents : null,
    hourlyRateCents: paid ? occurrence.hourlyRateCents : null,
    expectedChildDurationMinutes: occurrence.expectedChildDurationMinutes,
    timerWarningMinutes: occurrence.timerWarningMinutes,
    unpaidTimeRequiresApproval: paid && occurrence.unpaidTimeRequiresApproval,
  };
}

export async function startTaskTime(actor: FamilyActor, occurrenceId: string, now = new Date()) {
  // Eine vergessene Zeit von gestern soll den neuen Start nicht blockieren.
  await closeOverdueTimers(actor.familyId, now);
  try {
    return await db.$transaction(async (tx) => {
      const occurrence = await loadOccurrence(tx, actor, occurrenceId);
      if (occurrence.status !== "open" && occurrence.status !== "in_progress") throw new TaskTimeError("time-task-closed");
      const entry = await tx.taskTimeEntry.create({ data: { ...entrySnapshot(occurrence), createdByUserId: actor.userId, startedAt: now } });
      await logEvent(tx, entry, "STARTED", actor.userId, now);
      if (occurrence.status === "open") await tx.taskOccurrence.update({ where: { id: occurrence.id }, data: { status: "in_progress" } });
      return entry.id;
    });
  } catch (error) {
    // Der eindeutige Index lässt pro Person nur eine laufende Zeit zu.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new TaskTimeError("time-already-running");
    throw error;
  }
}

/** Nachgetragene Zeit, wenn niemand die Uhr gestartet hat. */
export async function addManualTaskTime(actor: FamilyActor, occurrenceId: string, input: { startedAt: string; minutes: string; note?: string }, now = new Date()) {
  const startedAt = parseLocalDateTime(input.startedAt);
  const minutes = parseMinutes(input.minutes);
  if (!startedAt || !minutes) throw new TaskTimeError("time-invalid");
  const endedAt = new Date(startedAt.getTime() + minutes * 60_000);
  if (endedAt > now) throw new TaskTimeError("time-invalid");
  const note = input.note?.trim().slice(0, 500) || null;
  return db.$transaction(async (tx) => {
    const occurrence = await loadOccurrence(tx, actor, occurrenceId);
    return createCompletedEntry(tx, actor, occurrence, { source: "MANUAL", startedAt, endedAt, completionReason: note }, { type: "COMPLETED", occurredAt: now, reason: note ?? "Nachgetragen" });
  });
}

export function parseMinutes(value: string | null | undefined): number | null {
  const text = value?.trim() ?? "";
  if (!/^\d{1,4}$/.test(text)) return null;
  const minutes = Number(text);
  return minutes <= MAX_MANUAL_MINUTES ? minutes : null;
}

/** Schließt offene Pausen und rechnet die Pausensumme aus. */
async function settlePauses(tx: Prisma.TransactionClient, entry: StoredTimeEntry, end: Date) {
  let pausedMs = 0;
  for (const pause of entry.pauses) {
    const pauseEnd = pause.endedAt && pause.endedAt < end ? pause.endedAt : end;
    const pauseStart = pause.startedAt < end ? pause.startedAt : end;
    if (pause.endedAt?.getTime() !== pauseEnd.getTime()) await tx.taskTimePause.update({ where: { id: pause.id }, data: { startedAt: pauseStart, endedAt: pauseEnd } });
    pausedMs += pauseEnd.getTime() - pauseStart.getTime();
  }
  return Math.round(pausedMs / 1000);
}

async function completeEntry(tx: Prisma.TransactionClient, entry: StoredTimeEntry, endedAt: Date, completionReason: string | null) {
  await tx.taskTimeEntry.update({
    where: { id: entry.id },
    data: { status: "COMPLETED", endedAt, accumulatedPauseSeconds: await settlePauses(tx, entry, endedAt), completionReason, reviewStatus: initialReviewStatus(entry) },
  });
}

export async function applyTimerAction(actor: FamilyActor, entryId: string, action: Exclude<TaskTimeAction, "START">, reason?: string, now = new Date()) {
  await closeOverdueTimers(actor.familyId, now);
  await db.$transaction(async (tx) => {
    const entry = await lockEntry(tx, actor, entryId);
    if (!canApplyTaskTimeAction(entry.status, action)) throw new TaskTimeError("time-state");
    if (action === "PAUSE") {
      await tx.taskTimePause.create({ data: { taskTimeEntryId: entry.id, startedAt: now } });
      await tx.taskTimeEntry.update({ where: { id: entry.id }, data: { status: "PAUSED" } });
      await logEvent(tx, entry, "PAUSED", actor.userId, now);
    } else if (action === "RESUME") {
      await tx.taskTimePause.updateMany({ where: { taskTimeEntryId: entry.id, endedAt: null }, data: { endedAt: now } });
      await tx.taskTimeEntry.update({ where: { id: entry.id }, data: { status: "RUNNING" } });
      await logEvent(tx, entry, "RESUMED", actor.userId, now);
    } else if (action === "COMPLETE") {
      await completeEntry(tx, entry, now, null);
      await logEvent(tx, entry, "COMPLETED", actor.userId, now);
    } else {
      const text = requireReason(reason);
      await tx.taskTimeEntry.update({ where: { id: entry.id }, data: { status: "CANCELLED", endedAt: now, accumulatedPauseSeconds: await settlePauses(tx, entry, now), cancellationReason: text } });
      await logEvent(tx, entry, "CANCELLED", actor.userId, now, text);
    }
  });
}

/**
 * Stoppt vergessene Zeiten rückwirkend um Mitternacht (Ortszeit). Läuft beim Öffnen der betroffenen Seiten
 * und zusätzlich über `npm run timers:close`; mehrfaches Ausführen ändert nichts.
 */
export async function closeOverdueTimers(familyId?: string, now = new Date()) {
  const today = fromWallTime(startOfWallDay(toWallTime(now)));
  const overdue = await db.taskTimeEntry.findMany({
    where: { ...(familyId ? { familyId } : {}), status: { in: ["RUNNING", "PAUSED"] }, startedAt: { lt: today } },
    select: { id: true },
  });
  let closed = 0;
  for (const { id } of overdue) {
    closed += await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "TaskTimeEntry" WHERE "id" = ${id} FOR UPDATE`;
      const entry = await tx.taskTimeEntry.findUnique({ where: { id }, include: timeEntryInclude });
      if (!entry || (entry.status !== "RUNNING" && entry.status !== "PAUSED")) return 0;
      const midnight = fromWallTime(addWallDays(startOfWallDay(toWallTime(entry.startedAt)), 1));
      await completeEntry(tx, entry, midnight, "Um Mitternacht automatisch gestoppt");
      await logEvent(tx, entry, "MIDNIGHT_STOP", null, midnight);
      return 1;
    });
  }
  return closed;
}

/** Bucht die Differenz zwischen Soll und bisher Gebuchtem. Bestehende Buchungen bleiben unangetastet. */
async function bookTimeEntry(tx: Prisma.TransactionClient, actor: FamilyActor, entryId: string, note: string) {
  const entry = await tx.taskTimeEntry.findUniqueOrThrow({ where: { id: entryId }, include: { ...timeEntryInclude, taskOccurrence: { select: { titleSnapshot: true } } } });
  await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${entry.childId} FOR UPDATE`;
  const booked = await tx.workAccountEntry.aggregate({ where: { taskTimeEntryId: entry.id }, _sum: { amountCents: true } });

  let target = describeTimeEntry(entry).amountCents;
  if (entry.payMode === "FIXED_AMOUNT") {
    // Der Festbetrag gilt pro Aufgabe, auch wenn sie in mehreren Etappen erledigt wurde.
    const other = await tx.workAccountEntry.aggregate({ where: { taskTimeEntryId: { not: entry.id }, taskTimeEntry: { taskOccurrenceId: entry.taskOccurrenceId } }, _sum: { amountCents: true } });
    if ((other._sum.amountCents ?? 0) > 0) target = 0;
  }
  const difference = target - (booked._sum.amountCents ?? 0);
  if (difference === 0) return;

  const latest = await tx.workAccountEntry.findFirst({ where: { taskTimeEntryId: entry.id, reversalEntry: null }, orderBy: { createdAt: "desc" } });
  const balance = await tx.workAccountEntry.aggregate({ where: { childId: entry.childId }, _sum: { amountCents: true } });
  await tx.workAccountEntry.create({
    data: {
      familyId: entry.familyId,
      childId: entry.childId,
      amountCents: difference,
      balanceAfterCents: (balance._sum.amountCents ?? 0) + difference,
      source: latest ? "ADJUSTMENT" : "TASK_TIME",
      taskTimeEntryId: entry.id,
      reversedEntryId: latest?.id ?? null,
      createdByUserId: actor.userId,
      note: latest ? `Korrektur ${entry.taskOccurrence.titleSnapshot}: ${note}` : entry.taskOccurrence.titleSnapshot,
    },
  });
}

export async function reviewTaskTime(actor: FamilyActor, entryId: string, decision: "APPROVED" | "REJECTED" | "RETURNED", reason?: string, now = new Date()) {
  requireManager(actor);
  const text = decision === "APPROVED" ? reason?.trim() || null : requireReason(reason);
  await db.$transaction(async (tx) => {
    const entry = await lockEntry(tx, actor, entryId);
    if (entry.status !== "COMPLETED" || entry.reviewStatus === "APPROVED" || entry.reviewStatus === "NOT_REQUIRED") throw new TaskTimeError("time-reviewed");
    await tx.taskTimeEntry.update({ where: { id: entry.id }, data: { reviewStatus: decision, reviewedAt: now, reviewedByUserId: actor.userId, reviewReason: text } });
    const label = { APPROVED: "Freigegeben", REJECTED: "Abgelehnt", RETURNED: "Zur Korrektur zurückgegeben" }[decision];
    await logEvent(tx, entry, "REVIEWED", actor.userId, now, text ? `${label}: ${text}` : label);
    if (decision === "APPROVED") await bookTimeEntry(tx, actor, entry.id, text ?? label);
  });
}

/** Eltern korrigieren jederzeit; ein Kind nur, wenn die Zeit zu ihm zurückgegeben wurde. */
export async function correctTaskTime(actor: FamilyActor, entryId: string, input: { minutes: string; reason: string }, now = new Date()) {
  const minutes = parseMinutes(input.minutes);
  if (minutes === null) throw new TaskTimeError("time-invalid");
  const reason = requireReason(input.reason);
  await db.$transaction(async (tx) => {
    const entry = await lockEntry(tx, actor, entryId);
    if (entry.status !== "COMPLETED") throw new TaskTimeError("time-state");
    const manager = isManagerRole(actor.role);
    if (!manager && entry.reviewStatus !== "RETURNED") throw new TaskTimeError("time-forbidden");
    const before = Math.round(describeTimeEntry(entry, now).workedMs / 60_000);
    await tx.taskTimeEntry.update({
      where: { id: entry.id },
      data: { correctedWorkedSeconds: minutes * 60, ...(manager ? {} : { reviewStatus: "PENDING" as const }) },
    });
    await logEvent(tx, entry, "CORRECTED", actor.userId, now, `${before} → ${minutes} Min.: ${reason}`);
    if (entry.reviewStatus === "APPROVED") await bookTimeEntry(tx, actor, entry.id, reason);
  });
}

export async function getOccurrenceTimeData(actor: FamilyActor, occurrenceId: string) {
  await closeOverdueTimers(actor.familyId);
  const scope = ownScope(actor);
  const occurrence = await db.taskOccurrence.findFirst({
    where: { id: occurrenceId, familyId: actor.familyId, ...(scope.childId ? { familyMemberId: scope.childId } : {}) },
    include: {
      member: true,
      subtasks: { orderBy: { position: "asc" } },
      taskTemplate: { select: { id: true, description: true, expectedChildDurationMinutes: true, recurrenceType: true, isActive: true } },
      timeEntries: { include: { ...timeEntryInclude, events: { orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }], include: { actor: { select: { name: true } } } } }, orderBy: { startedAt: "desc" } },
    },
  });
  if (!occurrence) return null;
  const running = await db.taskTimeEntry.findFirst({
    where: { childId: occurrence.familyMemberId, status: { in: ["RUNNING", "PAUSED"] } },
    include: { taskOccurrence: { select: { id: true, titleSnapshot: true } } },
  });
  return { occurrence, running };
}
