import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { TaskTimeError, type FamilyActor } from "@/lib/task-time-store";

/** Probelauf: Ein Elternteil erledigt eine Aufgabe selbst und misst Dauer und Schritte. Es entsteht keine Vergütung. */

function requireManager(actor: FamilyActor) {
  if (!isManagerRole(actor.role)) throw new TaskTimeError("time-forbidden");
}

export async function listReferenceRuns(actor: FamilyActor) {
  requireManager(actor);
  return db.taskReferenceRun.findMany({
    where: { familyId: actor.familyId },
    include: { createdBy: { select: { id: true, name: true } }, taskTemplate: { select: { title: true } } },
    orderBy: { startedAt: "desc" },
    take: 30,
  });
}

export async function startReferenceRun(actor: FamilyActor, title: string, now = new Date()) {
  requireManager(actor);
  if (title.trim().length < 2) throw new TaskTimeError("reference-title");
  try {
    await db.taskReferenceRun.create({ data: { familyId: actor.familyId, title: title.trim().slice(0, 120), startedAt: now, createdByUserId: actor.userId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new TaskTimeError("time-already-running");
    throw error;
  }
}

/** Speichert Notiz und Schritte; mit stop endet die Messung. */
export async function saveReferenceRun(actor: FamilyActor, runId: string, input: { note?: string; steps: string[]; stop: boolean }, now = new Date()) {
  requireManager(actor);
  const run = await db.taskReferenceRun.findFirst({ where: { id: runId, familyId: actor.familyId } });
  if (!run) throw new TaskTimeError("time-not-found");
  await db.taskReferenceRun.update({
    where: { id: run.id },
    data: {
      note: input.note?.trim().slice(0, 1000) || null,
      steps: input.steps.map((step) => step.trim().slice(0, 200)).filter(Boolean).slice(0, 30),
    },
  });
  if (input.stop) await db.taskReferenceRun.updateMany({ where: { id: run.id, endedAt: null }, data: { endedAt: now } });
}

export async function deleteReferenceRun(actor: FamilyActor, runId: string) {
  requireManager(actor);
  await db.taskReferenceRun.deleteMany({ where: { id: runId, familyId: actor.familyId } });
}

export function referenceRunMinutes(run: { startedAt: Date; endedAt: Date | null }) {
  return run.endedAt ? Math.max(1, Math.round((run.endedAt.getTime() - run.startedAt.getTime()) / 60_000)) : null;
}
