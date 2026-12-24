import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { MoneyDirection, MoneyOccurrenceStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireFamilyAdmin, requireFamilyAdminOrChild } from "@/lib/family-context";
import { parseEuroToCents } from "@/lib/money";
import { todayKey } from "@/lib/local-time";
import { bookMoneyWithTransaction, reverseMoneyTransaction } from "@/lib/finances";

export type ChildMoneyDirection = "INCOME" | "EXPENSE";
export type ChildMoneyOccurrenceStatus = "OPEN" | "PAID_CASH" | "TRANSFERRED" | "SAVED" | "SKIPPED" | "REVERSED";

export type ChildMoneyRuleInput = {
  id: string;
  childId: string;
  title: string;
  amountCents: number;
  direction: ChildMoneyDirection;
  destinationLabel: string | null;
  financeAccountId?: string | null;
  autoConfirm?: boolean;
  visibleToChild: boolean;
  active: boolean;
};

export type PreparedMoneyOccurrence = {
  ruleId: string;
  childId: string;
  dueMonth: string;
  amountCentsSnapshot: number;
  titleSnapshot: string;
  destinationSnapshot: string | null;
  financeAccountIdSnapshot: string | null;
  autoConfirmSnapshot: boolean;
};

const statusLabels: Record<ChildMoneyOccurrenceStatus, string> = {
  OPEN: "Noch offen",
  PAID_CASH: "Bar ausgezahlt",
  TRANSFERRED: "Überwiesen",
  SAVED: "Gespart / zurückgelegt",
  SKIPPED: "Ausgelassen",
  REVERSED: "Storniert",
};

const moneyRuleSchema = z.object({
  childId: z.string().min(1),
  financeAccountId: z.string().optional(),
  title: z.string().trim().min(2),
  amount: z.string().min(1),
  direction: z.enum(["INCOME", "EXPENSE"]),
  destinationLabel: z.string().trim().optional(),
  autoConfirm: z.boolean(),
  visibleToChild: z.boolean(),
});

const occurrenceStatusSchema = z.object({
  occurrenceId: z.string().min(1),
  status: z.enum(["OPEN", "PAID_CASH", "TRANSFERRED", "SAVED", "SKIPPED"]),
});

export function monthKey(date = new Date()): string {
  return todayKey(date).slice(0, 7);
}

export function signedRuleAmount(rule: Pick<ChildMoneyRuleInput, "amountCents" | "direction">): number {
  return rule.direction === "EXPENSE" ? -rule.amountCents : rule.amountCents;
}

export function visibleChildMoneyRules<T extends Pick<ChildMoneyRuleInput, "visibleToChild" | "active">>(rules: T[]): T[] {
  return rules.filter((rule) => rule.active && rule.visibleToChild);
}

export function sumChildMoneyRules(rules: Pick<ChildMoneyRuleInput, "amountCents" | "direction">[]): number {
  return rules.reduce((sum, rule) => sum + signedRuleAmount(rule), 0);
}

export function prepareMoneyOccurrencesForMonth(
  rules: ChildMoneyRuleInput[],
  dueMonth: string,
): PreparedMoneyOccurrence[] {
  return rules
    .filter((rule) => rule.active)
    .map((rule) => ({
      ruleId: rule.id,
      childId: rule.childId,
      dueMonth,
      amountCentsSnapshot: rule.amountCents,
      titleSnapshot: rule.title,
      destinationSnapshot: rule.destinationLabel,
      financeAccountIdSnapshot: rule.financeAccountId ?? null,
      autoConfirmSnapshot: rule.autoConfirm ?? false,
    }));
}

export function moneyOccurrenceStatusLabel(status: ChildMoneyOccurrenceStatus | MoneyOccurrenceStatus): string {
  return statusLabels[status as ChildMoneyOccurrenceStatus];
}

export function canReverseMoneyOccurrence(input: {
  status: ChildMoneyOccurrenceStatus | MoneyOccurrenceStatus;
  bookedTransactionId: string | null;
  reversalTransactionId: string | null;
}): boolean {
  return input.status !== "REVERSED" && Boolean(input.bookedTransactionId) && !input.reversalTransactionId;
}

async function bookOccurrenceIfNeeded(occurrenceId: string, userId: string) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "MoneyOccurrence" WHERE "id" = ${occurrenceId} FOR UPDATE`;
    const occurrence = await tx.moneyOccurrence.findUnique({
      where: { id: occurrenceId },
      include: { rule: true },
    });
    if (!occurrence || occurrence.bookedTransactionId || !occurrence.financeAccountIdSnapshot || ["OPEN", "SKIPPED", "REVERSED"].includes(occurrence.status)) return;

    const transaction = await bookMoneyWithTransaction(tx, {
      familyId: occurrence.familyId,
      userId,
      accountId: occurrence.financeAccountIdSnapshot,
      type: occurrence.rule.direction === "EXPENSE" ? "loan" : "allowance",
      title: occurrence.titleSnapshot,
      amountCents: occurrence.amountCentsSnapshot,
    });
    if (!transaction) return;
    await tx.moneyOccurrence.update({
      where: { id: occurrence.id },
      data: { bookedTransactionId: transaction.id },
    });
  });
}

export async function ensureMoneyOccurrencesForMonth(familyId: string, dueMonth = monthKey()) {
  const rules = await db.moneyRule.findMany({
    where: { familyId, active: true, child: { archivedAt: null } },
    orderBy: { createdAt: "asc" },
  });

  for (const rule of rules) {
    const occurrence = await db.moneyOccurrence.upsert({
      where: { ruleId_dueMonth: { ruleId: rule.id, dueMonth } },
      update: {},
      create: {
        familyId,
        ruleId: rule.id,
        childId: rule.childId,
        financeAccountIdSnapshot: rule.financeAccountId,
        dueMonth,
        amountCentsSnapshot: rule.amountCents,
        titleSnapshot: rule.title,
        destinationSnapshot: rule.destinationLabel,
        autoConfirmSnapshot: rule.autoConfirm,
        status: rule.autoConfirm ? "TRANSFERRED" : "OPEN",
        confirmedByParentId: rule.autoConfirm ? rule.createdByUserId : null,
        confirmedAt: rule.autoConfirm ? new Date() : null,
      },
    });
    if (occurrence.autoConfirmSnapshot) await bookOccurrenceIfNeeded(occurrence.id, rule.createdByUserId);
  }
}

/** Haushaltsbuch-Saldo über alle Einträge, nicht nur über die zuletzt angezeigten. */
async function getLedgerBalances(familyId: string, filter: Prisma.ChildLedgerEntryWhereInput) {
  const sums = await db.childLedgerEntry.groupBy({
    by: ["childId", "direction"],
    where: { familyId, ...filter },
    _sum: { amountCents: true },
  });
  const balances = new Map<string, number>();
  for (const row of sums) {
    const amount = row._sum.amountCents ?? 0;
    balances.set(row.childId, (balances.get(row.childId) ?? 0) + (row.direction === "EXPENSE" ? -amount : amount));
  }
  return balances;
}

export async function getChildMoneyOverview() {
  const context = await requireFamilyAdmin();
  const dueMonth = monthKey();
  await ensureMoneyOccurrencesForMonth(context.family.id, dueMonth);

  const [children, rules, occurrences, accounts] = await Promise.all([
    db.familyMember.findMany({
      where: { archivedAt: null, familyId: context.family.id, role: "child" },
      include: {
        childLedgerEntries: {
          where: { visibility: "PARENT_VISIBLE" },
          include: { account: true },
          orderBy: { occurredAt: "desc" },
          take: 8,
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.moneyRule.findMany({
      where: { familyId: context.family.id },
      include: { child: true, account: true },
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    }),
    db.moneyOccurrence.findMany({
      where: { familyId: context.family.id, dueMonth },
      include: { child: true, rule: true, bookedTransaction: { include: { reversalTransaction: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.financeAccount.findMany({
      where: { familyId: context.family.id, member: { role: "child", archivedAt: null } },
      include: { member: true },
      orderBy: [{ member: { createdAt: "asc" } }, { isDefault: "desc" }, { createdAt: "asc" }],
    }),
  ]);

  const ledgerBalances = await getLedgerBalances(context.family.id, { visibility: "PARENT_VISIBLE" });
  return { context, dueMonth, children, rules, occurrences, accounts, ledgerBalances };
}

export async function getKidsMoneyData() {
  const context = await requireFamilyAdminOrChild();
  const childId = context.childMemberId;
  const dueMonth = monthKey();
  await ensureMoneyOccurrencesForMonth(context.family.id, dueMonth);

  const children = await db.familyMember.findMany({
    where: { archivedAt: null, familyId: context.family.id, role: "child", ...(childId ? { id: childId } : {}) },
    include: {
      financeAccounts: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      moneyRules: { where: { active: true, visibleToChild: true }, include: { account: true }, orderBy: { createdAt: "asc" } },
      moneyOccurrences: {
        where: { dueMonth, rule: { visibleToChild: true } },
        include: { rule: true, bookedTransaction: true },
        orderBy: { createdAt: "asc" },
      },
      childLedgerEntries: {
        // Private Einträge gehören nur dem Kind selbst, auch wenn Eltern den Kinder-Modus öffnen.
        where: childId ? {} : { visibility: "PARENT_VISIBLE" },
        include: { account: true },
        orderBy: { occurredAt: "desc" },
        take: 6,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const ledgerBalances = await getLedgerBalances(context.family.id, childId ? { childId } : { visibility: "PARENT_VISIBLE" });
  return { dueMonth, children, ledgerBalances };
}

/**
 * Kind und Richtung stehen nach dem Anlegen fest, weil frühere Monate darauf verweisen. Eine Änderung
 * gilt ab dem laufenden Monat, falls der noch offen ist, sonst ab dem nächsten.
 */
export async function saveMoneyRule(formData: FormData, ruleId?: string) {
  const context = await requireFamilyAdmin();
  const parsed = moneyRuleSchema.safeParse({
    childId: formData.get("childId")?.toString(),
    financeAccountId: formData.get("financeAccountId")?.toString(),
    title: formData.get("title")?.toString(),
    amount: formData.get("amount")?.toString(),
    direction: formData.get("direction")?.toString(),
    destinationLabel: formData.get("destinationLabel")?.toString(),
    autoConfirm: formData.get("autoConfirm") === "on",
    visibleToChild: formData.get("visibleToChild") === "on",
  });

  if (!parsed.success) redirect("/app/finance?error=invalid-money-rule");
  const amountCents = parseEuroToCents(parsed.data.amount);
  if (amountCents === null || amountCents <= 0) redirect("/app/finance?error=invalid-amount");

  const child = await db.familyMember.findFirst({
    where: { archivedAt: null, id: parsed.data.childId, familyId: context.family.id, role: "child" },
  });
  if (!child) redirect("/app/finance?error=invalid-member");

  const account = parsed.data.financeAccountId
    ? await db.financeAccount.findFirst({ where: { id: parsed.data.financeAccountId, familyId: context.family.id, familyMemberId: child.id } })
    : null;
  if (parsed.data.financeAccountId && !account) redirect("/app/finance?error=invalid-account");

  const data = {
    financeAccountId: account?.id ?? null,
    title: parsed.data.title,
    amountCents,
    destinationLabel: parsed.data.destinationLabel || account?.name || null,
    autoConfirm: parsed.data.autoConfirm,
    visibleToChild: parsed.data.visibleToChild,
  };
  if (ruleId) {
    const changed = await db.$transaction(async (tx) => {
      const { count } = await tx.moneyRule.updateMany({ where: { id: ruleId, familyId: context.family.id, childId: child.id, active: true }, data });
      if (count === 1) await tx.moneyOccurrence.deleteMany({ where: { ruleId, dueMonth: monthKey(), status: "OPEN", bookedTransactionId: null } });
      return count === 1;
    });
    if (!changed) redirect("/app/finance?error=not-found");
  } else {
    await db.moneyRule.create({ data: { ...data, familyId: context.family.id, childId: child.id, direction: parsed.data.direction as MoneyDirection, createdByUserId: context.user.id } });
  }

  await ensureMoneyOccurrencesForMonth(context.family.id, monthKey());
  revalidatePath("/app/finance");
  revalidatePath("/app/kids");
}

export async function deactivateMoneyRule(ruleId: string) {
  const context = await requireFamilyAdmin();
  await db.moneyRule.updateMany({
    where: { id: ruleId, familyId: context.family.id },
    data: { active: false },
  });
  revalidatePath("/app/finance");
  revalidatePath("/app/kids");
}

export async function reverseMoneyOccurrence(occurrenceId: string) {
  const context = await requireFamilyAdmin();
  const occurrence = await db.moneyOccurrence.findFirst({
    where: { id: occurrenceId, familyId: context.family.id },
    include: { bookedTransaction: { include: { reversalTransaction: true } } },
  });
  if (!occurrence || !canReverseMoneyOccurrence({
    status: occurrence.status,
    bookedTransactionId: occurrence.bookedTransactionId,
    reversalTransactionId: occurrence.bookedTransaction?.reversalTransactionId ?? null,
  })) {
    return null;
  }

  const reversal = await reverseMoneyTransaction(occurrence.bookedTransactionId!, { occurrenceId: occurrence.id });
  if (!reversal) return null;

  const updated = await db.moneyOccurrence.updateMany({
    where: { id: occurrence.id, familyId: context.family.id, status: { not: "REVERSED" } },
    data: { status: "REVERSED", confirmedByParentId: context.user.id, confirmedAt: new Date() },
  });
  if (updated.count !== 1) throw new Error("Die Monatsposition wurde bereits storniert.");

  return reversal;
}

export async function markMoneyOccurrenceStatus(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = occurrenceStatusSchema.safeParse({
    occurrenceId: formData.get("occurrenceId")?.toString(),
    status: formData.get("status")?.toString(),
  });
  if (!parsed.success) redirect("/app/finance?error=invalid-money-status");

  const existing = await db.moneyOccurrence.findFirst({
    where: { id: parsed.data.occurrenceId, familyId: context.family.id },
  });
  if (!existing || existing.bookedTransactionId || existing.status === "REVERSED") {
    redirect("/app/finance?error=invalid-money-status");
  }

  const occurrence = await db.moneyOccurrence.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status as MoneyOccurrenceStatus,
      confirmedByParentId: parsed.data.status === "OPEN" ? null : context.user.id,
      confirmedAt: parsed.data.status === "OPEN" ? null : new Date(),
    },
  });
  if (parsed.data.status !== "OPEN") await bookOccurrenceIfNeeded(occurrence.id, context.user.id);
  revalidatePath("/app/finance");
  revalidatePath("/app/kids");
}
