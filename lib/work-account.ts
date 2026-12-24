import type { Prisma, WorkPayoutMethod } from "@prisma/client";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { parseEuroToCents } from "@/lib/money";
import { closeOverdueTimers, TaskTimeError, timeEntryInclude, type FamilyActor } from "@/lib/task-time-store";

/**
 * Arbeitskonto: freigegebene Aufgabenzeiten und Auszahlungen. Bewusst getrennt von den Kinderkonten.
 * Der Saldo ist die Summe der Buchungen und kann nach einer Korrektur negativ sein. Es werden keine Bankdaten gespeichert.
 */

const CASH_STEP_CENTS = 1000;
const openPayoutStatuses = ["PENDING", "APPROVED"] as const;

export function payoutMethodLabel(method: WorkPayoutMethod) {
  return method === "CASH" ? "Bar" : method === "TRANSFER" ? "Überweisung" : "Anders";
}

export function parsePayoutInput(input: { amount?: string; method?: string; note?: string }) {
  const amountCents = parseEuroToCents(input.amount ?? "");
  const method = input.method === "CASH" || input.method === "TRANSFER" ? input.method : null;
  if (!amountCents || !method) return { error: "payout-invalid" } as const;
  if (method === "CASH" && amountCents % CASH_STEP_CENTS !== 0) return { error: "payout-cash-step" } as const;
  return { amountCents, method, note: input.note?.trim().slice(0, 200) || null } as const;
}

async function accountTotals(tx: Prisma.TransactionClient, childId: string) {
  const [balance, reserved] = await Promise.all([
    tx.workAccountEntry.aggregate({ where: { childId }, _sum: { amountCents: true } }),
    tx.workPayoutRequest.aggregate({ where: { childId, status: { in: [...openPayoutStatuses] } }, _sum: { amountCents: true } }),
  ]);
  const balanceCents = balance._sum.amountCents ?? 0;
  const reservedCents = reserved._sum.amountCents ?? 0;
  return { balanceCents, reservedCents, availableCents: balanceCents - reservedCents };
}

/** Kinder beantragen nur für sich, Eltern für jedes Kind. */
export async function requestPayout(actor: FamilyActor, input: { childId?: string; amount?: string; method?: string; note?: string }) {
  const childId = isManagerRole(actor.role) ? input.childId : actor.childMemberId;
  if (!childId || actor.role === "viewer") throw new TaskTimeError("time-forbidden");
  const parsed = parsePayoutInput(input);
  if ("error" in parsed) throw new TaskTimeError(parsed.error ?? "payout-invalid");
  return db.$transaction(async (tx) => {
    // Das Profil ist gesperrt, damit parallele Anträge nicht dasselbe Guthaben verplanen.
    await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${childId} FOR UPDATE`;
    const child = await tx.familyMember.findFirst({ where: { id: childId, familyId: actor.familyId, role: "child", archivedAt: null } });
    if (!child) throw new TaskTimeError("invalid-child");
    if ((await accountTotals(tx, child.id)).availableCents < parsed.amountCents) throw new TaskTimeError("payout-too-high");
    const request = await tx.workPayoutRequest.create({ data: { familyId: actor.familyId, childId: child.id, requestedByUserId: actor.userId, ...parsed } });
    return request.id;
  });
}

export type PayoutDecision = "APPROVE" | "PAY" | "REJECT" | "CANCEL";

export async function decidePayout(actor: FamilyActor, requestId: string, decision: PayoutDecision, reason?: string, now = new Date()) {
  const manager = isManagerRole(actor.role);
  if (!manager && !(actor.role === "child" && actor.childMemberId && decision === "CANCEL")) throw new TaskTimeError("time-forbidden");
  const text = reason?.trim().slice(0, 500) || null;
  if (decision === "REJECT" && (!text || text.length < 3)) throw new TaskTimeError("time-reason");

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "WorkPayoutRequest" WHERE "id" = ${requestId} FOR UPDATE`;
    const request = await tx.workPayoutRequest.findFirst({ where: { id: requestId, familyId: actor.familyId, ...(manager ? {} : { childId: actor.childMemberId ?? "" }) } });
    const allowed: readonly string[] = decision === "APPROVE" || !manager ? ["PENDING"] : openPayoutStatuses;
    if (!request || !allowed.includes(request.status)) throw new TaskTimeError("payout-state");
    const review = { reviewedByUserId: actor.userId, reviewedAt: now };
    if (decision === "APPROVE") await tx.workPayoutRequest.update({ where: { id: request.id }, data: { status: "APPROVED", ...review } });
    if (decision === "REJECT") await tx.workPayoutRequest.update({ where: { id: request.id }, data: { status: "REJECTED", rejectedAt: now, reviewReason: text, ...review } });
    if (decision === "CANCEL") await tx.workPayoutRequest.update({ where: { id: request.id }, data: { status: "CANCELLED", cancelledAt: now, reviewReason: text } });
    if (decision !== "PAY") return;

    await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${request.childId} FOR UPDATE`;
    const { balanceCents } = await accountTotals(tx, request.childId);
    await tx.workPayoutRequest.update({ where: { id: request.id }, data: { status: "PAID", paidAt: now, ...(request.reviewedAt ? {} : review) } });
    await tx.workAccountEntry.create({
      data: {
        familyId: actor.familyId,
        childId: request.childId,
        amountCents: -request.amountCents,
        balanceAfterCents: balanceCents - request.amountCents,
        source: "PAYOUT",
        payoutRequestId: request.id,
        createdByUserId: actor.userId,
        note: `Auszahlung (${payoutMethodLabel(request.method)})`,
      },
    });
  });
}

export async function getWorkAccountData(actor: FamilyActor) {
  await closeOverdueTimers(actor.familyId);
  const childFilter = actor.childMemberId ? { childId: actor.childMemberId } : {};
  const [children, timeEntries, payouts] = await Promise.all([
    db.familyMember.findMany({ where: { familyId: actor.familyId, role: "child", archivedAt: null, ...(actor.childMemberId ? { id: actor.childMemberId } : {}) }, orderBy: { createdAt: "asc" } }),
    db.taskTimeEntry.findMany({
      where: { familyId: actor.familyId, ...childFilter, OR: [{ status: { in: ["RUNNING", "PAUSED"] } }, { status: "COMPLETED", reviewStatus: { in: ["PENDING", "RETURNED"] } }] },
      include: { ...timeEntryInclude, child: true, taskOccurrence: { select: { id: true, titleSnapshot: true } } },
      orderBy: { startedAt: "asc" },
    }),
    db.workPayoutRequest.findMany({
      where: { familyId: actor.familyId, ...childFilter },
      include: { child: true },
      orderBy: { requestedAt: "desc" },
      take: 30,
    }),
  ]);
  const accounts = await Promise.all(children.map(async (child) => ({
    child,
    ...(await accountTotals(db, child.id)),
    entries: await db.workAccountEntry.findMany({ where: { childId: child.id }, orderBy: { createdAt: "desc" }, take: 30 }),
  })));
  return {
    accounts,
    active: timeEntries.filter((entry) => entry.status !== "COMPLETED"),
    pending: timeEntries.filter((entry) => entry.reviewStatus === "PENDING" && entry.status === "COMPLETED"),
    returned: timeEntries.filter((entry) => entry.reviewStatus === "RETURNED"),
    openPayouts: payouts.filter((request) => request.status === "PENDING" || request.status === "APPROVED"),
    closedPayouts: payouts.filter((request) => request.status !== "PENDING" && request.status !== "APPROVED"),
  };
}

/** Zahlen für die Startseite der Eltern. */
export async function countOpenWorkReviews(familyId: string) {
  const [times, payouts] = await Promise.all([
    db.taskTimeEntry.count({ where: { familyId, status: "COMPLETED", reviewStatus: "PENDING" } }),
    db.workPayoutRequest.count({ where: { familyId, status: { in: [...openPayoutStatuses] } } }),
  ]);
  return { times, payouts };
}
