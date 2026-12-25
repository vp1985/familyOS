import { after } from "next/server";
import type { FamilyUserRole, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { requireFamilyContext } from "@/lib/family-context";
import { sendPush, type PushKind, type PushMessage, type PushSender } from "@/lib/push";

/**
 * Wer wird worüber benachrichtigt? Eltern, wenn ein Kind auf sie wartet; das Kind, wenn die Antwort da ist.
 * Die Texte erscheinen auf dem Sperrbildschirm, darum ohne Beträge und Begründungen.
 */
type Actor = { familyId: string; userId: string; role: FamilyUserRole };

function managersOf(actor: Actor): Prisma.FamilyUserWhereInput {
  return { familyId: actor.familyId, role: { in: ["owner", "admin"] } };
}

function childLogin(actor: Actor, childId: string): Prisma.FamilyUserWhereInput {
  return { familyId: actor.familyId, role: "child", familyMemberId: childId, member: { archivedAt: null } };
}

function notify(actor: Actor, recipients: Prisma.FamilyUserWhereInput, kind: PushKind, message: PushMessage, send?: PushSender) {
  return sendPush({
    session: {
      user: {
        id: { not: actor.userId },
        NOT: { mutedPushKinds: { has: kind } },
        familyUsers: { some: { ...recipients, childAccountEnabled: true } },
      },
    },
  }, message, send);
}

export async function notifyTime(actor: Actor, entryId: string, send?: PushSender) {
  const entry = await db.taskTimeEntry.findFirst({
    where: { id: entryId, familyId: actor.familyId },
    select: { id: true, childId: true, reviewStatus: true, child: { select: { name: true } }, taskOccurrence: { select: { titleSnapshot: true } } },
  });
  if (!entry) return;
  const url = "/app/work-account";
  const tag = `time-${entry.id}`;
  const title = entry.taskOccurrence.titleSnapshot;
  if (!isManagerRole(actor.role)) {
    if (entry.reviewStatus === "PENDING") await notify(actor, managersOf(actor), "work", { title: "Zeit wartet auf Freigabe", body: `${entry.child.name}: ${title}`, url, tag }, send);
    return;
  }
  const answers: Partial<Record<typeof entry.reviewStatus, string>> = { APPROVED: "Zeit freigegeben", RETURNED: "Zeit bitte korrigieren", REJECTED: "Zeit abgelehnt" };
  const answer = answers[entry.reviewStatus];
  if (answer) await notify(actor, childLogin(actor, entry.childId), "work", { title: answer, body: title, url, tag }, send);
}

export async function notifyPayout(actor: Actor, requestId: string, send?: PushSender) {
  const request = await db.workPayoutRequest.findFirst({
    where: { id: requestId, familyId: actor.familyId },
    select: { id: true, childId: true, status: true, child: { select: { name: true } } },
  });
  if (!request) return;
  const url = "/app/work-account";
  const tag = `payout-${request.id}`;
  if (!isManagerRole(actor.role)) {
    if (request.status === "PENDING") await notify(actor, managersOf(actor), "work", { title: "Auszahlung beantragt", body: `${request.child.name} wartet auf deine Antwort.`, url, tag }, send);
    return;
  }
  const answers: Partial<Record<typeof request.status, string>> = { APPROVED: "Auszahlung genehmigt", PAID: "Auszahlung erledigt", REJECTED: "Auszahlung abgelehnt", CANCELLED: "Auszahlung storniert" };
  const answer = answers[request.status];
  if (answer) await notify(actor, childLogin(actor, request.childId), "work", { title: answer, body: "Details stehen im Arbeitskonto.", url, tag }, send);
}

export async function notifyTask(actor: Actor, occurrenceId: string, send?: PushSender) {
  const task = await db.taskOccurrence.findFirst({
    where: { id: occurrenceId, familyId: actor.familyId },
    select: { id: true, status: true, titleSnapshot: true, familyMemberId: true, member: { select: { name: true, role: true } } },
  });
  if (!task) return;
  if (isManagerRole(actor.role)) {
    if (task.status === "confirmed" && task.member.role === "child") {
      await notify(actor, childLogin(actor, task.familyMemberId), "tasks", { title: "Aufgabe bestätigt", body: task.titleSnapshot, url: "/app/kids", tag: `task-${task.id}` }, send);
    }
    return;
  }
  if (task.status !== "done") return;
  const waiting = await db.taskOccurrence.count({ where: { familyId: actor.familyId, familyMemberId: task.familyMemberId, status: "done" } });
  // Gleiches Kennzeichen pro Person: Wer fünf Aufgaben abhakt, löst eine Meldung mit Zähler aus statt fünf.
  await notify(actor, managersOf(actor), "tasks", {
    title: waiting > 1 ? `${waiting} Aufgaben warten auf Bestätigung` : "Aufgabe wartet auf Bestätigung",
    body: `${task.member.name}: ${task.titleSnapshot}`,
    url: "/app/tasks",
    tag: `tasks-${task.familyMemberId}`,
  }, send);
}

/** Nach der Antwort an den Browser, damit niemand auf Google oder Apple wartet. */
function later(work: () => Promise<unknown>) {
  after(() => work().catch((error) => console.error("Benachrichtigung fehlgeschlagen:", (error as Error).message)));
}

export function announceTime(actor: Actor, entryId: string) {
  later(() => notifyTime(actor, entryId));
}

export function announcePayout(actor: Actor, requestId: string) {
  later(() => notifyPayout(actor, requestId));
}

/** An der Familientafel ist niemand angemeldet, darum erfahren es alle Eltern. */
export function announceBoardTask(familyId: string, occurrenceId: string) {
  later(() => notifyTask({ familyId, userId: "", role: "viewer" }, occurrenceId));
}

export async function announceTask(occurrenceId: string) {
  const { family, user, role } = await requireFamilyContext();
  later(() => notifyTask({ familyId: family.id, userId: user.id, role }, occurrenceId));
}
