import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { mayAutoConfirmTask } from "@/lib/family-access-policy";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { bookMoneyWithTransaction } from "@/lib/finances";
import { isHolidayBreak } from "@/lib/holidays";
import { addWallDays, endOfWallDay, startOfWallDay, wallNow } from "@/lib/local-time";
import { parseEuroToCents } from "@/lib/money";
import { parseTaskCompensationConfig } from "@/lib/task-time";

export type TaskStatus = "open" | "in_progress" | "done" | "confirmed" | "skipped" | "missed";
export type TaskRecurrenceType = "once" | "daily" | "weekly" | "monthly" | "weekdays";

type InvalidInput = { success: false };
type PayFields = {
  payMode: "NONE" | "FIXED_AMOUNT" | "HOURLY_RATE";
  fixedAmountCents: number | null;
  hourlyRateCents: number | null;
  expectedChildDurationMinutes: number | null;
  timerWarningMinutes: number | null;
  unpaidTimeRequiresApproval: boolean;
};
type RewardFields = {
  drachmenReward?: number | null;
  xpReward?: number | null;
  moneyRewardCents?: number | null;
  badgeRewardTitle?: string | null;
  badgeRewardIcon?: string | null;
};

const taskStatusLabels: Record<TaskStatus, string> = {
  open: "Offen",
  in_progress: "In Arbeit",
  done: "Erledigt",
  confirmed: "Bestätigt",
  skipped: "Übersprungen",
  missed: "Verpasst",
};

const kanbanStatuses: TaskStatus[] = ["open", "in_progress", "done", "confirmed"];
const allowedStatuses = new Set<TaskStatus>(["open", "in_progress", "done", "confirmed", "skipped", "missed"]);

const taskTemplateSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  category: z.string().trim().min(2),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  familyMemberIds: z.array(z.string().trim().min(1)).min(1),
  subtasks: z.array(z.string().trim().min(1)).default([]),
  recurrenceType: z.enum(["once", "daily", "weekly", "monthly", "weekdays"]).default("once"),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  pausesOnHolidays: z.boolean().default(false),
  startsAt: z.date(),
  endsAt: z.date().optional(),
  dueTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  drachmenReward: z.coerce.number().int().min(0).optional(),
  xpReward: z.coerce.number().int().min(0).optional(),
  moneyRewardCents: z.number().int().min(0).optional(),
  badgeRewardTitle: z.string().trim().optional(),
  badgeRewardIcon: z.string().trim().optional(),
  requiresConfirmation: z.boolean().default(true),
  requiredForUnlock: z.boolean().default(false),
  unlockNeedsConfirmation: z.boolean().default(false),
  doneByTraining: z.boolean().default(false),
});

function invalid(): InvalidInput {
  return { success: false };
}

export function isInvalidInput<T>(input: T | InvalidInput): input is InvalidInput {
  return typeof input === "object" && input !== null && "success" in input && input.success === false;
}

function nonEmpty(values: FormDataEntryValue[]) {
  return values.map((value) => value.toString().trim()).filter(Boolean);
}

function optionalNumber(value: FormDataEntryValue | null) {
  const text = value?.toString().trim() ?? "";
  return text ? text : undefined;
}

function parseDateInput(value: FormDataEntryValue | null) {
  const text = value?.toString().trim() ?? "";
  if (!text) return null;
  const date = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeOptionalText(value: FormDataEntryValue | null) {
  const text = value?.toString().trim() ?? "";
  return text || undefined;
}

/** Lohnmodell und Zeitangaben. Zwei Beträge gleichzeitig oder ein Betrag ohne Modell sind ungültig. */
function parsePayFields(formData: FormData): PayFields | null {
  const cents = (name: string) => {
    const text = formData.get(name)?.toString().trim() ?? "";
    return text ? parseEuroToCents(text) ?? "ungültig" : null;
  };
  const config = parseTaskCompensationConfig({
    mode: formData.get("payMode")?.toString() || "NONE",
    fixedAmountCents: cents("fixedAmountEuro"),
    hourlyRateCents: cents("hourlyRateEuro"),
    expectedChildDurationMinutes: formData.get("expectedChildDurationMinutes")?.toString(),
    timerWarningMinutes: formData.get("timerWarningMinutes")?.toString(),
  });
  if ("success" in config) return null;
  return {
    payMode: config.mode,
    fixedAmountCents: config.mode === "FIXED_AMOUNT" ? config.fixedAmountCents : null,
    hourlyRateCents: config.mode === "HOURLY_RATE" ? config.hourlyRateCents : null,
    expectedChildDurationMinutes: config.expectedChildDurationMinutes,
    timerWarningMinutes: config.timerWarningMinutes,
    unpaidTimeRequiresApproval: config.mode === "NONE" && formData.get("unpaidTimeRequiresApproval") === "on",
  };
}

export function parseTaskTemplateInput(formData: FormData) {
  const startsAt = parseDateInput(formData.get("startsAt"));
  const endsAt = parseDateInput(formData.get("endsAt"));
  const moneyText = formData.get("moneyRewardEuro")?.toString().trim() ?? "";
  const moneyRewardCents = moneyText ? parseEuroToCents(moneyText) : undefined;

  if (!startsAt || moneyRewardCents === null) return invalid();
  if (endsAt && endsAt < startsAt) return invalid();
  const pay = parsePayFields(formData);
  // Lohn über die Zeit und Geldbonus fürs Abhaken würden dieselbe Arbeit doppelt bezahlen.
  if (!pay || (pay.payMode !== "NONE" && moneyRewardCents)) return invalid();

  const parsed = taskTemplateSchema.safeParse({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    category: formData.get("category")?.toString() || "haushalt",
    priority: formData.get("priority")?.toString() || "medium",
    familyMemberIds: nonEmpty(formData.getAll("familyMemberId")),
    subtasks: nonEmpty(formData.getAll("subtask")),
    recurrenceType: formData.get("recurrenceType")?.toString() || "once",
    weekdays: nonEmpty(formData.getAll("weekday")),
    pausesOnHolidays: formData.get("pausesOnHolidays") === "on" && (formData.get("recurrenceType")?.toString() || "once") !== "once",
    startsAt,
    endsAt: endsAt ?? undefined,
    dueTime: normalizeOptionalText(formData.get("dueTime")),
    drachmenReward: optionalNumber(formData.get("drachmenReward")),
    xpReward: optionalNumber(formData.get("xpReward")),
    moneyRewardCents,
    badgeRewardTitle: normalizeOptionalText(formData.get("badgeRewardTitle")),
    badgeRewardIcon: normalizeOptionalText(formData.get("badgeRewardIcon")),
    requiresConfirmation: formData.get("approvalMode") !== "auto" && formData.get("requiresConfirmation") !== "false",
    requiredForUnlock: formData.get("requiredForUnlock") === "on",
    unlockNeedsConfirmation: formData.get("requiredForUnlock") === "on" && formData.get("unlockNeedsConfirmation") === "on",
    doneByTraining: formData.get("doneByTraining") === "on",
  });

  if (!parsed.success) return invalid();
  if (parsed.data.recurrenceType === "weekdays" && parsed.data.weekdays.length === 0) return invalid();

  return {
    ...parsed.data,
    description: parsed.data.description ?? "",
    subtasks: parsed.data.subtasks,
    // Was vor dem Freischalten nötig ist, prüfen immer die Eltern.
    requiresConfirmation: parsed.data.requiresConfirmation || parsed.data.requiredForUnlock,
    weekdays: Array.from(new Set(parsed.data.weekdays)).sort((a, b) => a - b),
    drachmenReward: parsed.data.drachmenReward ?? 0,
    xpReward: parsed.data.xpReward ?? 0,
    moneyRewardCents: parsed.data.moneyRewardCents ?? 0,
    badgeRewardTitle: parsed.data.badgeRewardTitle ?? "",
    badgeRewardIcon: parsed.data.badgeRewardIcon ?? "🏅",
    ...pay,
  };
}

export function parseTaskStatusInput(status: string | null | undefined) {
  if (!status || !allowedStatuses.has(status as TaskStatus)) return invalid();
  return { status: status as TaskStatus };
}

function withTime(date: Date, dueTime?: string | null) {
  const result = new Date(date);
  const [hours = "0", minutes = "0"] = (dueTime ?? "00:00").split(":");
  result.setUTCHours(Number(hours), Number(minutes), 0, 0);
  return result;
}

export const TASK_HORIZON_DAYS = 30;

/** Monatsserien behalten ihren Tag; im kürzeren Monat gilt der letzte Tag (31.01. → 28.02. → 31.03.). */
function addMonthsClamped(date: Date, months: number) {
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, Math.min(date.getUTCDate(), lastDay)));
}

function occurrenceDates(input: { recurrenceType: TaskRecurrenceType; weekdays: number[]; startsAt: Date; endsAt?: Date | null; from: Date; until: Date }) {
  if (input.recurrenceType === "once") return [input.startsAt];

  const end = input.endsAt && input.endsAt < input.until ? input.endsAt : input.until;
  const dates: Date[] = [];
  for (let step = 0; ; step += 1) {
    const cursor = input.recurrenceType === "monthly"
      ? addMonthsClamped(input.startsAt, step)
      : addWallDays(input.startsAt, input.recurrenceType === "weekly" ? step * 7 : step);
    if (cursor > end) return dates;
    if (cursor < input.from) continue;
    if (input.recurrenceType !== "weekdays" || input.weekdays.includes(cursor.getUTCDay())) dates.push(cursor);
  }
}

export function generateTaskOccurrences(input: {
  taskTemplateId: string;
  title: string;
  familyMemberIds: string[];
  recurrenceType: TaskRecurrenceType;
  weekdays: number[];
  startsAt: Date;
  endsAt?: Date | null;
  dueTime?: string | null;
  horizonDays?: number;
  /** Zeitraum für das Fortschreiben einer Serie; ohne Angabe gilt startsAt bis startsAt + horizonDays. */
  from?: Date;
  until?: Date;
  isPaused?: (date: Date) => boolean;
  rewards?: RewardFields;
  pay?: PayFields;
  requiresConfirmation?: boolean;
}) {
  const dates = occurrenceDates({
    recurrenceType: input.recurrenceType,
    weekdays: input.weekdays,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    from: input.from ?? input.startsAt,
    until: input.until ?? addWallDays(input.startsAt, input.horizonDays ?? TASK_HORIZON_DAYS),
  }).filter((date) => input.recurrenceType === "once" || !input.isPaused?.(date));

  return dates.flatMap((date) => input.familyMemberIds.map((familyMemberId) => ({
    taskTemplateId: input.taskTemplateId,
    familyMemberId,
    titleSnapshot: input.title,
    requiresConfirmation: input.requiresConfirmation ?? true,
    dueAt: withTime(date, input.dueTime),
    drachmenReward: input.rewards?.drachmenReward ?? 0,
    xpReward: input.rewards?.xpReward ?? 0,
    moneyRewardCents: input.rewards?.moneyRewardCents ?? 0,
    badgeRewardTitle: input.rewards?.badgeRewardTitle ?? "",
    badgeRewardIcon: input.rewards?.badgeRewardIcon ?? "🏅",
    ...(input.pay ? {
      payMode: input.pay.payMode,
      fixedAmountCents: input.pay.fixedAmountCents,
      hourlyRateCents: input.pay.hourlyRateCents,
      expectedChildDurationMinutes: input.pay.expectedChildDurationMinutes,
      timerWarningMinutes: input.pay.timerWarningMinutes,
      unpaidTimeRequiresApproval: input.pay.unpaidTimeRequiresApproval,
    } : {}),
  })));
}

export function resolveTaskCompletionStatus(input: { requestedStatus: TaskStatus; requiresConfirmation: boolean }) {
  if (input.requestedStatus === "done" && !input.requiresConfirmation) return "confirmed";
  return input.requestedStatus;
}

export function groupTaskOccurrencesByStatus<T extends { status: string }>(items: T[]) {
  return kanbanStatuses.map((status) => ({
    status,
    label: taskStatusLabels[status],
    items: items.filter((item) => item.status === status),
  }));
}

export function buildTaskRewardOperations(input: {
  occurrenceId: string;
  familyMemberId: string;
  title: string;
  drachmenReward?: number | null;
  xpReward?: number | null;
  moneyRewardCents?: number | null;
  badgeRewardTitle?: string | null;
  badgeRewardIcon?: string | null;
  alreadyBooked: boolean;
}) {
  if (input.alreadyBooked) return {};
  const reason = `Aufgabe bestätigt: ${input.title}`;
  return {
    ...(input.drachmenReward && input.drachmenReward > 0 ? { pointTransaction: { familyMemberId: input.familyMemberId, points: input.drachmenReward, reason } } : {}),
    ...(input.moneyRewardCents && input.moneyRewardCents > 0 ? { moneyTransaction: { familyMemberId: input.familyMemberId, amountCents: input.moneyRewardCents, title: `Aufgabenbonus: ${input.title}` } } : {}),
    ...(input.badgeRewardTitle ? { badgeAssignment: { familyMemberId: input.familyMemberId, title: input.badgeRewardTitle, icon: input.badgeRewardIcon || "🏅", description: `Erhalten durch Aufgabe: ${input.title}` } } : {}),
    ...(input.xpReward && input.xpReward > 0 ? { xpEvent: { familyMemberId: input.familyMemberId, xp: input.xpReward, reason } } : {}),
  };
}

async function ensureMembers(familyId: string, memberIds: string[]) {
  const members = await db.familyMember.findMany({ where: { archivedAt: null, familyId, id: { in: memberIds } } });
  return members.length === new Set(memberIds).size ? members : null;
}

type TaskSeries = Prisma.TaskTemplateGetPayload<{ include: { subtasks: true; assignments: true } }>;

/** Die Familie wird immer vor der Serie gesperrt, damit ein Wechsel des Bundeslands und neue Termine nicht aneinander vorbeilaufen. */
async function lockHolidayState(tx: Prisma.TransactionClient, familyId: string) {
  const [family] = await tx.$queryRaw<Array<{ holidayState: string | null }>>`SELECT "holidayState" FROM "Family" WHERE "id" = ${familyId} FOR SHARE`;
  return family?.holidayState ?? null;
}

/** Offene Termine ohne Zeiten, Medienzeit oder Listen; nur solche darf eine Planänderung entfernen. */
const replaceable = {
  status: "open",
  timeEntries: { none: {} },
  linkedMediaRestrictions: { none: {} },
  checklistInstances: { none: {} },
} satisfies Prisma.TaskOccurrenceWhereInput;

const dayKey = (memberId: string, date: Date | null) => `${memberId} ${date?.toISOString().slice(0, 10)}`;

function buildOccurrenceRows(template: TaskSeries, familyMemberIds: string[], from: Date, until: Date, holidayState: string | null) {
  return generateTaskOccurrences({
    taskTemplateId: template.id,
    title: template.title,
    familyMemberIds,
    recurrenceType: template.recurrenceType,
    weekdays: template.weekdays,
    startsAt: template.startsAt ?? from,
    endsAt: template.endsAt,
    dueTime: template.dueTime,
    rewards: template,
    pay: template,
    requiresConfirmation: template.requiresConfirmation,
    from,
    until,
    isPaused: (date) => template.pausesOnHolidays && isHolidayBreak(holidayState, date),
  }).map((occurrence) => ({
    familyId: template.familyId,
    planningEventId: template.planningEventId,
    ...occurrence,
    drachmenReward: occurrence.drachmenReward || null,
    xpReward: occurrence.xpReward || null,
    moneyRewardCents: occurrence.moneyRewardCents || null,
    badgeRewardTitle: occurrence.badgeRewardTitle || null,
    badgeRewardIcon: occurrence.badgeRewardTitle ? occurrence.badgeRewardIcon : null,
    subtasks: { create: template.subtasks.map((subtask) => ({ titleSnapshot: subtask.title, position: subtask.position })) },
  }));
}

/**
 * Schreibt wiederkehrende Aufgaben fort und markiert überholte Termine als verpasst.
 * Läuft beim Öffnen der Aufgaben-, Start- und Kinderseite; ein eigener Cronjob ist nicht nötig.
 */
export async function refreshTaskSeries(familyId: string, now = wallNow()) {
  const today = startOfWallDay(now);
  const until = addWallDays(today, TASK_HORIZON_DAYS);
  const refillBefore = addWallDays(today, TASK_HORIZON_DAYS - 7);
  const due = await db.taskTemplate.findMany({
    where: {
      familyId,
      isActive: true,
      recurrenceType: { not: "once" },
      startsAt: { not: null },
      OR: [{ generatedUntil: null }, { generatedUntil: { lt: refillBefore } }],
    },
    include: { subtasks: true, assignments: { where: { member: { archivedAt: null } } } },
  });

  for (const template of due) {
    if (!template.startsAt) continue;
    // Serien aus der Zeit vor generatedUntil haben Termine für die ersten 30 Tage.
    const generatedUntil = template.generatedUntil ?? addWallDays(template.startsAt, TASK_HORIZON_DAYS);
    const nextDay = addWallDays(generatedUntil, 1);
    const from = nextDay > today ? nextDay : today;
    if (from > until) continue;
    await db.$transaction(async (tx) => {
      const holidayState = await lockHolidayState(tx, familyId);
      // Nur ein paralleler Aufruf gewinnt, sonst entstünden doppelte Termine.
      const claimed = await tx.taskTemplate.updateMany({
        where: { id: template.id, generatedUntil: template.generatedUntil, updatedAt: template.updatedAt },
        data: { generatedUntil: until },
      });
      if (claimed.count !== 1) return;
      for (const data of buildOccurrenceRows(template, template.assignments.map((assignment) => assignment.familyMemberId), from, until, holidayState)) {
        await tx.taskOccurrence.create({ data });
      }
    });
  }

  await db.$executeRaw`
    UPDATE "TaskOccurrence" AS o SET "status" = 'missed', "updatedAt" = now()
    FROM "TaskTemplate" AS t
    WHERE t."id" = o."taskTemplateId" AND o."familyId" = ${familyId}
      AND t."recurrenceType" <> 'once' AND o."status" = 'open' AND o."dueAt" < ${today}
      AND EXISTS (
        SELECT 1 FROM "TaskOccurrence" AS n
        WHERE n."taskTemplateId" = o."taskTemplateId" AND n."familyMemberId" = o."familyMemberId"
          AND n."dueAt" > o."dueAt" AND n."dueAt" <= ${endOfWallDay(now)}
      )`;
  await closeTasksBeforeBreak(familyId, today);
}

/** Auch ein ausgelassener Termin löst den vorigen ab. Sonst bliebe die letzte Aufgabe vor den Ferien wochenlang überfällig. */
async function closeTasksBeforeBreak(familyId: string, today: Date) {
  const overdue = { status: "open", dueAt: { lt: today } } satisfies Prisma.TaskOccurrenceWhereInput;
  const series = await db.taskTemplate.findMany({
    where: { familyId, isActive: true, pausesOnHolidays: true, startsAt: { not: null }, occurrences: { some: overdue } },
    include: { family: { select: { holidayState: true } } },
  });
  for (const template of series) {
    const { holidayState } = template.family;
    const skipped = occurrenceDates({ ...template, startsAt: template.startsAt!, from: template.startsAt!, until: today })
      .findLast((date) => isHolidayBreak(holidayState, date));
    if (skipped) await db.taskOccurrence.updateMany({ where: { ...overdue, taskTemplateId: template.id, dueAt: { lt: skipped } }, data: { status: "missed" } });
  }
}

/** Setzt das Bundesland und gleicht die schon eingetragenen Termine aller Serien mit Ferienpause ab. */
export async function changeHolidayState(familyId: string, holidayState: string | null, now = wallNow()) {
  const today = startOfWallDay(now);
  await db.$transaction(async (tx) => {
    const [family] = await tx.$queryRaw<Array<{ holidayState: string | null }>>`SELECT "holidayState" FROM "Family" WHERE "id" = ${familyId} FOR UPDATE`;
    if (!family || family.holidayState === holidayState) return;
    await tx.family.update({ where: { id: familyId }, data: { holidayState } });

    const series = await tx.taskTemplate.findMany({
      where: { familyId, isActive: true, pausesOnHolidays: true, recurrenceType: { not: "once" } },
      include: { subtasks: true, assignments: { where: { member: { archivedAt: null } } }, occurrences: { where: { dueAt: { gte: today } }, select: { id: true, dueAt: true, familyMemberId: true } } },
    });
    for (const { occurrences, ...template } of series) {
      const paused = occurrences.filter(({ dueAt }) => dueAt && isHolidayBreak(holidayState, dueAt)).map(({ id }) => id);
      await tx.taskOccurrence.deleteMany({ where: { ...replaceable, id: { in: paused } } });
      if (!template.generatedUntil) continue;
      const taken = new Set(occurrences.map((occurrence) => dayKey(occurrence.familyMemberId, occurrence.dueAt)));
      const rows = buildOccurrenceRows(template, template.assignments.map((assignment) => assignment.familyMemberId), today, template.generatedUntil, holidayState);
      // Nur bisher pausierte Tage kommen zurück, einzeln gelöschte Termine bleiben weg.
      for (const data of rows) {
        if (isHolidayBreak(family.holidayState, data.dueAt) && !taken.has(dayKey(data.familyMemberId, data.dueAt))) await tx.taskOccurrence.create({ data });
      }
    }
  }, { timeout: 20_000 });
}

export async function getTasksPageData(filter: { memberId?: string; showAll?: boolean } = {}) {
  const context = await requireEverydayContext(["owner", "admin", "viewer"]);
  await refreshTaskSeries(context.family.id);
  const now = wallNow();
  const today = endOfWallDay(now);
  const upcomingLimit = addWallDays(today, 7);
  const confirmedSince = addWallDays(startOfWallDay(now), -14);
  const memberFilter = { member: { archivedAt: null }, ...(filter.memberId ? { familyMemberId: filter.memberId } : {}) };
  const include = {
    member: true,
    taskTemplate: { select: { recurrenceType: true, isActive: true, description: true, requiredForUnlock: true } },
    subtasks: { orderBy: { position: "asc" as const } },
    checklistInstances: { include: { items: true }, orderBy: { createdAt: "desc" as const } },
    timeEntries: { where: { status: { in: ["RUNNING" as const, "PAUSED" as const] } }, select: { id: true } },
  };
  const [members, active, finished, hiddenUpcomingCount] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    db.taskOccurrence.findMany({
      where: {
        familyId: context.family.id,
        ...memberFilter,
        OR: [
          { status: { in: ["in_progress", "done"] } },
          { status: "open", ...(filter.showAll ? {} : { OR: [{ dueAt: null }, { dueAt: { lte: upcomingLimit } }] }) },
        ],
      },
      include,
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      take: 300,
    }),
    db.taskOccurrence.findMany({
      where: { familyId: context.family.id, ...memberFilter, status: "confirmed", confirmedAt: { gte: confirmedSince } },
      include,
      orderBy: { confirmedAt: "desc" },
      take: 30,
    }),
    filter.showAll ? Promise.resolve(0) : db.taskOccurrence.count({ where: { familyId: context.family.id, ...memberFilter, status: "open", dueAt: { gt: upcomingLimit } } }),
  ]);
  // Betreuer sehen keine Geldbeträge.
  const occurrences = [...active, ...finished].map((item) => context.canManage ? item : { ...item, moneyRewardCents: null, fixedAmountCents: null, hourlyRateCents: null });
  return {
    context,
    members,
    today,
    hiddenUpcomingCount,
    groups: groupTaskOccurrencesByStatus(occurrences),
  };
}

export async function getNewTaskPageData(referenceRunId?: string) {
  const context = await requireFamilyAdmin();
  const referenceRun = referenceRunId ? await db.taskReferenceRun.findFirst({ where: { id: referenceRunId, familyId: context.family.id, endedAt: { not: null } } }) : null;
  const members = await db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] });
  return { context, members, referenceRun };
}

type ParsedTaskTemplate = Exclude<ReturnType<typeof parseTaskTemplateInput>, InvalidInput>;

function templateFields(parsed: ParsedTaskTemplate) {
  return {
    title: parsed.title,
    description: parsed.description || null,
    category: parsed.category,
    priority: parsed.priority,
    requiresConfirmation: parsed.requiresConfirmation,
    requiredForUnlock: parsed.requiredForUnlock,
    unlockNeedsConfirmation: parsed.unlockNeedsConfirmation,
    doneByTraining: parsed.doneByTraining,
    recurrenceType: parsed.recurrenceType,
    weekdays: parsed.weekdays,
    pausesOnHolidays: parsed.pausesOnHolidays,
    startsAt: parsed.startsAt,
    endsAt: parsed.endsAt ?? null,
    dueTime: parsed.dueTime ?? null,
    drachmenReward: parsed.drachmenReward || null,
    xpReward: parsed.xpReward || null,
    moneyRewardCents: parsed.moneyRewardCents || null,
    badgeRewardTitle: parsed.badgeRewardTitle || null,
    badgeRewardIcon: parsed.badgeRewardIcon || null,
    payMode: parsed.payMode,
    fixedAmountCents: parsed.fixedAmountCents,
    hourlyRateCents: parsed.hourlyRateCents,
    expectedChildDurationMinutes: parsed.expectedChildDurationMinutes,
    timerWarningMinutes: parsed.timerWarningMinutes,
    unpaidTimeRequiresApproval: parsed.unpaidTimeRequiresApproval,
  };
}

export async function createTaskTemplate(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parseTaskTemplateInput(formData);
  if (isInvalidInput(parsed)) redirect("/app/tasks/new?error=invalid-task");
  const members = await ensureMembers(context.family.id, parsed.familyMemberIds);
  if (!members) redirect("/app/tasks/new?error=invalid-member");
  if (parsed.payMode !== "NONE" && members.some((member) => member.role !== "child")) redirect("/app/tasks/new?error=pay-only-children");

  const today = startOfWallDay(wallNow());
  // Eine Serie mit Start in der Vergangenheit erzeugt keine rückwirkenden Aufgaben.
  const from = parsed.recurrenceType !== "once" && parsed.startsAt < today ? today : parsed.startsAt;
  const until = addWallDays(from, TASK_HORIZON_DAYS);

  return db.$transaction(async (tx) => {
    const holidayState = await lockHolidayState(tx, context.family.id);
    const template = await tx.taskTemplate.create({
      data: {
        familyId: context.family.id,
        ...templateFields(parsed),
        generatedUntil: until,
        createdByUserId: context.user.id,
        assignments: { create: parsed.familyMemberIds.map((familyMemberId) => ({ familyMemberId })) },
        subtasks: { create: parsed.subtasks.map((title, position) => ({ title, position })) },
      },
      include: { subtasks: true, assignments: true },
    });

    for (const data of buildOccurrenceRows(template, parsed.familyMemberIds, from, until, holidayState)) {
      await tx.taskOccurrence.create({ data });
    }
    const referenceRunId = formData.get("referenceRunId")?.toString();
    if (referenceRunId) await tx.taskReferenceRun.updateMany({ where: { id: referenceRunId, familyId: context.family.id }, data: { taskTemplateId: template.id } });
    return template.id;
  });
}

/**
 * Ändert eine Aufgabe samt ihrer noch offenen Termine. Erledigte und bestätigte Termine bleiben, wie sie waren.
 * Termine werden nur neu erzeugt, wenn sich Zeitplan oder Personen ändern; einzeln gelöschte kehren sonst nicht zurück.
 */
export async function updateTaskSeriesWithTransaction(tx: Prisma.TransactionClient, familyId: string, templateId: string, parsed: ParsedTaskTemplate, now = wallNow()) {
  const holidayState = await lockHolidayState(tx, familyId);
  // Die Sperre hält das Fortschreiben der Serie und ein zweites Speichern auf.
  await tx.$queryRaw`SELECT "id" FROM "TaskTemplate" WHERE "id" = ${templateId} FOR UPDATE`;
  const old = await tx.taskTemplate.findFirst({ where: { id: templateId, familyId, isActive: true }, include: { assignments: true } });
  if (!old) return false;

  const today = startOfWallDay(now);
  const once = parsed.recurrenceType === "once";
  // Zwischen „einmalig“ und Serie gibt es keinen gemeinsamen Zeitplan, daher beginnt alles neu.
  const switched = (old.recurrenceType === "once") !== once;
  const fields = templateFields(parsed);
  if (switched && fields.startsAt < today) fields.startsAt = today;
  const scheduleChanged = switched
    || (!once && (old.recurrenceType !== parsed.recurrenceType
      || old.startsAt?.getTime() !== fields.startsAt.getTime()
      || old.endsAt?.getTime() !== fields.endsAt?.getTime()
      || old.pausesOnHolidays !== fields.pausesOnHolidays
      || old.weekdays.join() !== fields.weekdays.join()));
  const oldMemberIds = old.assignments.map((assignment) => assignment.familyMemberId);
  const addedMemberIds = parsed.familyMemberIds.filter((memberId) => !oldMemberIds.includes(memberId));

  // Verknüpfte Termine tragen Zeiten, Medienzeit oder Listen und werden nur angepasst, nie ersetzt.
  await tx.taskOccurrence.deleteMany({
    where: {
      taskTemplateId: old.id,
      ...replaceable,
      ...(switched ? {} : scheduleChanged ? { dueAt: { gte: today } } : { familyMemberId: { notIn: parsed.familyMemberIds } }),
    },
  });

  const from = !once && fields.startsAt < today ? today : fields.startsAt;
  const until = scheduleChanged || !old.generatedUntil ? addWallDays(from, TASK_HORIZON_DAYS) : old.generatedUntil;
  const template = await tx.taskTemplate.update({
    where: { id: old.id },
    data: {
      ...fields,
      generatedUntil: until,
      assignments: { deleteMany: { familyMemberId: { notIn: parsed.familyMemberIds } }, create: addedMemberIds.map((familyMemberId) => ({ familyMemberId })) },
      subtasks: { deleteMany: {}, create: parsed.subtasks.map((title, position) => ({ title, position })) },
    },
    include: { subtasks: true, assignments: true },
  });

  const remaining = await tx.taskOccurrence.findMany({ where: { taskTemplateId: old.id }, include: { _count: { select: { timeEntries: true } } } });
  for (const occurrence of remaining) {
    if (occurrence.status !== "open" && occurrence.status !== "in_progress") continue;
    const day = once ? fields.startsAt : occurrence.dueAt ?? fields.startsAt;
    await tx.taskOccurrence.update({
      where: { id: occurrence.id },
      data: {
        titleSnapshot: fields.title,
        dueAt: withTime(day, fields.dueTime),
        requiresConfirmation: fields.requiresConfirmation,
        drachmenReward: fields.drachmenReward,
        xpReward: fields.xpReward,
        moneyRewardCents: fields.moneyRewardCents,
        badgeRewardTitle: fields.badgeRewardTitle,
        badgeRewardIcon: fields.badgeRewardTitle ? fields.badgeRewardIcon : null,
        expectedChildDurationMinutes: fields.expectedChildDurationMinutes,
        timerWarningMinutes: fields.timerWarningMinutes,
        // Sobald Zeit erfasst ist, steht der vereinbarte Lohn fest.
        ...(occurrence._count.timeEntries > 0 ? {} : {
          payMode: fields.payMode,
          fixedAmountCents: fields.fixedAmountCents,
          hourlyRateCents: fields.hourlyRateCents,
          unpaidTimeRequiresApproval: fields.unpaidTimeRequiresApproval,
        }),
        subtasks: { deleteMany: {}, create: parsed.subtasks.map((titleSnapshot, position) => ({ titleSnapshot, position })) },
      },
    });
  }

  const taken = new Set(remaining.map((occurrence) => dayKey(occurrence.familyMemberId, occurrence.dueAt)));
  const memberIds = scheduleChanged ? parsed.familyMemberIds : addedMemberIds;
  for (const data of buildOccurrenceRows(template, memberIds, from, until, holidayState)) {
    if (!taken.has(dayKey(data.familyMemberId, data.dueAt))) await tx.taskOccurrence.create({ data });
  }
  return true;
}

export async function updateTaskTemplate(templateId: string, formData: FormData) {
  const context = await requireFamilyAdmin();
  const path = `/app/tasks/edit/${templateId}`;
  const parsed = parseTaskTemplateInput(formData);
  if (isInvalidInput(parsed)) redirect(`${path}?error=invalid-task`);
  const members = await ensureMembers(context.family.id, parsed.familyMemberIds);
  if (!members) redirect(`${path}?error=invalid-member`);
  if (parsed.payMode !== "NONE" && members.some((member) => member.role !== "child")) redirect(`${path}?error=pay-only-children`);
  if (!await db.$transaction((tx) => updateTaskSeriesWithTransaction(tx, context.family.id, templateId, parsed), { timeout: 20_000 })) redirect("/app/tasks?error=not-found");
}

export async function getEditTaskPageData(templateId: string) {
  const context = await requireFamilyAdmin();
  const template = await db.taskTemplate.findFirst({
    where: { id: templateId, familyId: context.family.id, isActive: true },
    include: { assignments: true, subtasks: { orderBy: { position: "asc" } }, occurrences: { orderBy: { dueAt: "desc" }, take: 1, select: { dueAt: true } } },
  });
  if (!template) redirect("/app/tasks?error=not-found");
  const members = await db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] });
  return { template, members };
}

type TaskActor = { familyId: string; userId: string; role: "owner" | "admin" | "viewer" | "child" };

/**
 * Einziger Weg, den Status einer Aufgabe zu ändern. Die Zeile ist gesperrt, damit doppelte Klicks
 * eine Belohnung nicht zweimal buchen; bestätigte Aufgaben sind abgeschlossen.
 */
async function changeTaskStatus(actor: TaskActor, occurrenceId: string, requestedStatus: TaskStatus) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "TaskOccurrence" WHERE "id" = ${occurrenceId} FOR UPDATE`;
    const occurrence = await tx.taskOccurrence.findFirst({ where: { id: occurrenceId, familyId: actor.familyId } });
    if (!occurrence || occurrence.status === "confirmed") return false;

    const autoConfirm = mayAutoConfirmTask(actor.role, {
      requiresConfirmation: occurrence.requiresConfirmation,
      hasMoneyReward: Boolean(occurrence.moneyRewardCents),
    });
    const nextStatus = resolveTaskCompletionStatus({ requestedStatus, requiresConfirmation: !autoConfirm });

    if (nextStatus !== "confirmed") {
      await tx.taskOccurrence.update({
        where: { id: occurrence.id },
        data: { status: nextStatus, doneAt: nextStatus === "done" ? new Date() : null },
      });
      return true;
    }

    await tx.taskOccurrence.update({
      where: { id: occurrence.id },
      data: { status: "confirmed", doneAt: occurrence.doneAt ?? new Date(), confirmedAt: new Date(), confirmedByUserId: actor.userId, rewardBookedAt: occurrence.rewardBookedAt ?? new Date() },
    });
    await bookTaskRewards(tx, actor, occurrence);
    return true;
  });
}

async function bookTaskRewards(tx: Prisma.TransactionClient, actor: TaskActor, occurrence: Prisma.TaskOccurrenceGetPayload<object>) {
  const rewards = buildTaskRewardOperations({
    occurrenceId: occurrence.id,
    familyMemberId: occurrence.familyMemberId,
    title: occurrence.titleSnapshot,
    drachmenReward: occurrence.drachmenReward,
    xpReward: occurrence.xpReward,
    moneyRewardCents: occurrence.moneyRewardCents,
    badgeRewardTitle: occurrence.badgeRewardTitle,
    badgeRewardIcon: occurrence.badgeRewardIcon,
    alreadyBooked: Boolean(occurrence.rewardBookedAt),
  });
  const booking = { familyId: actor.familyId, createdByUserId: actor.userId };

  if ("pointTransaction" in rewards && rewards.pointTransaction) {
    await tx.pointTransaction.create({ data: { ...booking, ...rewards.pointTransaction } });
  }
  if ("badgeAssignment" in rewards && rewards.badgeAssignment) {
    await tx.badgeAssignment.create({ data: { ...booking, ...rewards.badgeAssignment, visibleToFamily: true } });
  }
  if ("xpEvent" in rewards && rewards.xpEvent) {
    await tx.xpTransaction.create({ data: { ...booking, ...rewards.xpEvent } });
  }
  if ("moneyTransaction" in rewards && rewards.moneyTransaction) {
    const member = await tx.familyMember.findUniqueOrThrow({ where: { id: occurrence.familyMemberId } });
    if (member.role !== "child") return;
    const account = await tx.financeAccount.findFirst({ where: { familyMemberId: member.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] })
      ?? await tx.financeAccount.create({ data: { familyId: actor.familyId, familyMemberId: member.id, childCanBook: true, name: "Bargeld", kind: "CASH", isDefault: true } });
    await bookMoneyWithTransaction(tx, {
      familyId: actor.familyId,
      userId: actor.userId,
      accountId: account.id,
      type: "reward",
      title: rewards.moneyTransaction.title,
      amountCents: rewards.moneyTransaction.amountCents,
    });
  }
}

export async function updateTaskOccurrenceStatus(occurrenceId: string, status: TaskStatus) {
  const context = await requireFamilyAdmin();
  if (isInvalidInput(parseTaskStatusInput(status))) redirect("/app/tasks?error=invalid-status");
  const changed = await changeTaskStatus({ familyId: context.family.id, userId: context.user.id, role: context.role }, occurrenceId, status);
  if (!changed) redirect("/app/tasks?error=invalid-task");
}

/** Ohne eigene Rechteprüfung: Der Aufrufer legt fest, wer handelt und welche Aufgaben erreichbar sind. */
export async function completeOpenTask(actor: TaskActor, occurrenceId: string, reachable: Prisma.TaskOccurrenceWhereInput = {}) {
  const occurrence = await db.taskOccurrence.findFirst({
    where: { AND: [reachable, { id: occurrenceId, familyId: actor.familyId, status: { in: ["open", "in_progress"] } }] },
    select: { id: true },
  });
  return occurrence ? changeTaskStatus(actor, occurrence.id, "done") : false;
}

/** Abhaken: Eltern und Betreuer für alle, Kinder nur für eigene offene Aufgaben. */
export async function completeTaskOccurrence(occurrenceId: string) {
  const context = await requireEverydayContext();
  const errorPath = context.childMemberId ? "/app/kids?error=invalid-task" : "/app/tasks?error=invalid-task";
  const actor = { familyId: context.family.id, userId: context.user.id, role: context.role };
  if (!await completeOpenTask(actor, occurrenceId, context.childMemberId ? { familyMemberId: context.childMemberId } : {})) redirect(errorPath);
}

/** Entfernt einen einzelnen, noch nicht bestätigten Termin. */
export async function deleteTaskOccurrence(occurrenceId: string) {
  const context = await requireFamilyAdmin();
  const deleted = await db.taskOccurrence.deleteMany({
    where: { id: occurrenceId, familyId: context.family.id, status: { not: "confirmed" }, timeEntries: { none: {} }, linkedMediaRestrictions: { none: {} } },
  });
  if (deleted.count !== 1) redirect("/app/tasks?error=task-in-use");
}

/** Beendet eine Serie: Es entstehen keine neuen Termine, künftige offene verschwinden. */
export async function endTaskSeries(occurrenceId: string) {
  const context = await requireFamilyAdmin();
  const occurrence = await db.taskOccurrence.findFirst({ where: { id: occurrenceId, familyId: context.family.id }, select: { taskTemplateId: true } });
  if (!occurrence) redirect("/app/tasks?error=invalid-task");
  await db.$transaction([
    db.taskTemplate.update({ where: { id: occurrence.taskTemplateId }, data: { isActive: false } }),
    db.taskOccurrence.deleteMany({
      where: {
        taskTemplateId: occurrence.taskTemplateId,
        familyId: context.family.id,
        status: "open",
        dueAt: { gte: startOfWallDay(wallNow()) },
        timeEntries: { none: {} },
      },
    }),
  ]);
}

export { taskStatusLabels };
