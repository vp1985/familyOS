import { z } from "zod";
import { createSessionToken, hashSessionToken } from "@/lib/auth-utils";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import { endOfWallDay, formatDue, fromWallTime, startOfWallDay, wallNow } from "@/lib/local-time";
import { completeOpenTask, refreshTaskSeries } from "@/lib/tasks";

/**
 * Verbindung zum Freigabe-Assistenten. Er hat einen eigenen Schlüssel statt einer Anmeldung und erreicht
 * nur Aufgaben von Kindern, die vor dem Freischalten nötig sind. Bestätigen können weiterhin nur Eltern.
 */
export type BridgeAccess = { familyId: string; userId: string };

const required = { planningEventId: null, taskTemplate: { requiredForUnlock: true }, member: { archivedAt: null, role: "child" as const } };
const activeManager = { role: { in: ["owner" as const, "admin" as const] }, childAccountEnabled: true };

export async function findUnlockBridge(authorization: string | null, now = new Date()): Promise<BridgeAccess | null> {
  const token = authorization?.match(/^Bearer ([\w-]{20,200})$/)?.[1];
  if (!token) return null;
  const bridge = await db.unlockBridge.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { createdBy: { select: { familyUsers: { where: activeManager, select: { familyId: true } } } } },
  });
  // Wie bei der Familientafel: Verliert der Elternteil den Zugang, gilt auch sein Schlüssel nicht mehr.
  if (!bridge || !bridge.createdBy.familyUsers.some((link) => link.familyId === bridge.familyId)) return null;
  await db.unlockBridge.updateMany({ where: { id: bridge.id }, data: { lastSeenAt: now } });
  return { familyId: bridge.familyId, userId: bridge.createdByUserId };
}

/** Offene Pflichtaufgaben bis heute Abend, oder null, wenn es das Kind in dieser Familie nicht gibt. */
export async function getUnlockTasks(familyId: string, childId: string, instant = new Date()) {
  const child = await db.familyMember.findFirst({ where: { id: childId, familyId, role: "child", archivedAt: null }, select: { id: true } });
  if (!child) return null;
  const now = wallNow(instant);
  await refreshTaskSeries(familyId, now);
  const tasks = await db.taskOccurrence.findMany({
    where: { ...required, familyId, familyMemberId: child.id, status: { in: ["open", "in_progress"] }, OR: [{ dueAt: null }, { dueAt: { lte: endOfWallDay(now) } }] },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    select: { id: true, titleSnapshot: true, dueAt: true, subtasks: { orderBy: { position: "asc" }, select: { titleSnapshot: true } } },
  });
  return tasks.map((task) => ({
    id: task.id,
    title: task.titleSnapshot,
    steps: task.subtasks.map((step) => step.titleSnapshot),
    overdue: task.dueAt && task.dueAt < startOfWallDay(now) ? `seit ${formatDue(startOfWallDay(task.dueAt))}` : null,
  }));
}

/** Pflichtaufgaben, die das Kind am Tag von `instant` als erledigt gemeldet hat, auch schon bestätigte. */
export function reportedTasksToday(familyId: string, childId: string, instant = new Date()) {
  return db.taskOccurrence.findMany({
    where: { ...required, familyId, familyMemberId: childId, status: { in: ["done", "confirmed"] }, doneAt: { gte: fromWallTime(startOfWallDay(wallNow(instant))) } },
    orderBy: { doneAt: "asc" },
    select: { id: true, titleSnapshot: true },
  });
}

const id = z.string().min(1).max(64);
const names = z.array(z.string().trim().min(1).max(80)).min(1).max(30);
const HOUR = 60 * 60_000;
const requestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("done"), child: id, tasks: z.array(id).min(1).max(50) }),
  z.object({
    type: z.literal("unlock"), child: id, key: z.string().min(8).max(100), services: names, devices: names,
    startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), tasksChecked: z.boolean(),
  }).refine(({ startsAt, endsAt }) => {
    const length = Date.parse(endsAt) - Date.parse(startsAt);
    return length > 0 && length <= 24 * HOUR;
  }),
]);
export type BridgeRequest = z.infer<typeof requestSchema>;

export function parseBridgeRequest(input: unknown) {
  return requestSchema.safeParse(input).data ?? null;
}

/** Hakt gemeldete Aufgaben ab. Fremde, schon erledigte oder nicht verlangte bleiben unberührt. */
export async function reportTasksDone(access: BridgeAccess, childId: string, taskIds: string[]) {
  for (const taskId of new Set(taskIds)) {
    await completeOpenTask({ ...access, role: "viewer" }, taskId, { ...required, familyMemberId: childId });
  }
}

/** Vermerkt eine Freischaltung. Der Assistent darf dieselbe Meldung wiederholen; neu ist sie nur einmal. */
export async function recordUnlock(familyId: string, input: Extract<BridgeRequest, { type: "unlock" }>, now = new Date()) {
  const startsAt = new Date(input.startsAt);
  // Nachgeholte Meldungen dürfen alt sein, künftige sind ein Fehler.
  if (startsAt.getTime() > now.getTime() + 5 * 60_000 || startsAt.getTime() < now.getTime() - 48 * HOUR) return null;
  const child = await db.familyMember.findFirst({ where: { id: input.child, familyId, role: "child", archivedAt: null }, select: { id: true } });
  if (!child) return null;
  const { count } = await db.screenUnlock.createMany({
    data: [{ familyId, familyMemberId: child.id, requestKey: input.key, services: input.services, devices: input.devices, startsAt, endsAt: new Date(input.endsAt), tasksChecked: input.tasksChecked }],
    skipDuplicates: true,
  });
  const unlock = await db.screenUnlock.findUniqueOrThrow({ where: { familyId_requestKey: { familyId, requestKey: input.key } }, select: { id: true } });
  return { id: unlock.id, isNew: count === 1 };
}

/** Für die Startseite der Eltern: je Kind die heutigen Freischaltungen und der Stand der Pflichtaufgaben. */
export async function getTodayUnlocks(familyId: string, instant = new Date()) {
  const wallDay = startOfWallDay(wallNow(instant));
  const today = fromWallTime(wallDay);
  const children = await db.familyMember.findMany({
    where: { familyId, role: "child", archivedAt: null, screenUnlocks: { some: { startsAt: { gte: today } } } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, name: true, icon: true,
      screenUnlocks: { where: { startsAt: { gte: today } }, orderBy: { startsAt: "desc" }, take: 5, select: { id: true, services: true, devices: true, startsAt: true, endsAt: true, tasksChecked: true } },
      taskOccurrences: {
        where: { ...required, OR: [
          { status: { in: ["done", "confirmed"] }, doneAt: { gte: today } },
          { status: { in: ["open", "in_progress"] }, OR: [{ dueAt: null }, { dueAt: { lte: endOfWallDay(wallDay) } }] },
        ] },
        orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
        select: { id: true, titleSnapshot: true, status: true },
      },
    },
  });
  return children.map((child) => ({
    id: child.id, name: child.name, icon: child.icon, unlocks: child.screenUnlocks,
    tasks: child.taskOccurrences.map((task) => ({ id: task.id, title: task.titleSnapshot, status: task.status })),
  }));
}

export type UnlockSummary = Awaited<ReturnType<typeof getTodayUnlocks>>[number];

export function getUnlockBridge(familyId: string) {
  return db.unlockBridge.findUnique({ where: { familyId }, select: { lastSeenAt: true } });
}

/** Leer entfernt den Knopf. Ungültige Adressen ergeben undefined. */
export function parseUnlockUrl(input: string): string | null | undefined {
  const text = input.trim();
  if (!text) return null;
  const url = text.length <= 300 ? URL.parse(text) : null;
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
}

/** Adresse für den Knopf „Freigeben“ auf der Startseite der Eltern. PIN und Regeln bleiben beim Assistenten. */
export async function saveUnlockUrl(formData: FormData) {
  const { family } = await requireFamilyAdmin();
  const unlockUrl = parseUnlockUrl(formData.get("unlockUrl")?.toString() ?? "");
  if (unlockUrl === undefined) throw new Error("Die Adresse muss mit https:// beginnen.");
  await db.family.update({ where: { id: family.id }, data: { unlockUrl } });
}

/** Neuer Schlüssel samt Zuordnung der Kinder. Ein vorhandener Schlüssel gilt danach nicht mehr. */
export async function connectUnlockBridge() {
  const { family, user } = await requireFamilyAdmin();
  const token = createSessionToken();
  const data = { tokenHash: hashSessionToken(token), createdByUserId: user.id, createdAt: new Date(), lastSeenAt: null };
  await db.unlockBridge.upsert({ where: { familyId: family.id }, create: { familyId: family.id, ...data }, update: data });
  const children = await db.familyMember.findMany({ where: { familyId: family.id, role: "child", archivedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
  return { token, children };
}

export async function disconnectUnlockBridge() {
  const { family } = await requireFamilyAdmin();
  await db.unlockBridge.deleteMany({ where: { familyId: family.id } });
}
