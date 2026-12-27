import type { Prisma, ScreenUnlockStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireChildContext, requireFamilyAdmin, requireFamilyAdminOrChild } from "@/lib/family-context";
import { fromWallTime, startOfWallDay, wallNow } from "@/lib/local-time";
import { gatewayConfig, getCatalog, sendUnlock, type Catalog, type Gateway } from "@/lib/unlock-gateway";
import { getUnlockTasks, reportTasksDone } from "@/lib/unlocks";

/**
 * Freischalten in FamilyOS: Kinder im Rahmen ihrer Regeln, Eltern ohne Limit.
 * Minuten werden gebucht, bevor etwas gesendet wird. Nur ein sicherer Fehlschlag gibt sie zurück.
 */
const MINUTE = 60_000;
/** Länger braucht keine Antwort. Danach ist der Ausgang unklar, z. B. nach einem Neustart mittendrin. */
const PENDING_LIMIT = 4 * MINUTE;

export type UnlockActor = { familyId: string; childMemberId: string | null };
export type UnlockRequest = { childId: string; category: string; device: string; minutes: number };
export type UnlockError = "unlock-offline" | "unlock-not-allowed" | "unlock-tasks" | "unlock-hours" | "unlock-limit" | "unlock-running" | "unlock-unclear" | "invalid-child" | "invalid";

const minuteOfDay = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));

/** Minuten bis zum Ende der erlaubten Zeit, 0 außerhalb. */
export function minutesUntilClosed(window: { unlockFrom: string; unlockUntil: string }, now = new Date()) {
  const wall = wallNow(now);
  const current = wall.getUTCHours() * 60 + wall.getUTCMinutes();
  return current < minuteOfDay(window.unlockFrom) ? 0 : Math.max(0, minuteOfDay(window.unlockUntil) - current);
}

export function currentStatus(unlock: { status: ScreenUnlockStatus; createdAt: Date }, now = new Date()): ScreenUnlockStatus {
  return unlock.status === "pending" && now.getTime() - unlock.createdAt.getTime() > PENDING_LIMIT ? "unknown" : unlock.status;
}

const todayStart = (now: Date) => fromWallTime(startOfWallDay(wallNow(now)));

function usedMinutes(unlocks: { category: string | null; minutes: number | null; status: ScreenUnlockStatus; byParent: boolean }[], category: string) {
  return unlocks.filter((unlock) => unlock.category === category && !unlock.byParent && unlock.status !== "failed").reduce((sum, unlock) => sum + (unlock.minutes ?? 0), 0);
}

/** Prüft alles und bucht die Minuten. Gleichzeitige Anfragen für dasselbe Kind laufen nacheinander. */
export async function reserveUnlock(actor: UnlockActor, input: UnlockRequest, catalog: Catalog, now = new Date()): Promise<{ id: string } | { error: UnlockError }> {
  const childId = actor.childMemberId ?? input.childId;
  const byParent = actor.childMemberId === null;
  const category = catalog.categories.find((entry) => entry.id === input.category);
  const device = catalog.devices.find((entry) => entry.id === input.device);
  if (!category || !device?.categories.includes(category.id) || !catalog.durations.includes(input.minutes)) return { error: "invalid" };
  if (!byParent) {
    const tasks = await getUnlockTasks(actor.familyId, childId, now);
    if (!tasks) return { error: "invalid-child" };
    if (tasks.length > 0) return { error: "unlock-tasks" };
  }

  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "FamilyMember" WHERE "id" = ${childId} AND "familyId" = ${actor.familyId} AND "role" = 'child' AND "archivedAt" IS NULL FOR UPDATE`;
    if (locked.length !== 1) return { error: "invalid-child" as const };
    const member = await tx.familyMember.findUniqueOrThrow({
      where: { id: childId },
      select: { unlockFrom: true, unlockUntil: true, unlockRules: { where: { category: category.id } }, screenUnlocks: { where: { OR: [{ startsAt: { gte: todayStart(now) } }, { endsAt: { gt: now } }] } } },
    });
    const same = member.screenUnlocks.filter((unlock) => unlock.category === category.id && unlock.deviceId === device.id && unlock.endsAt > now);
    const statuses = same.map((unlock) => currentStatus(unlock, now));
    if (statuses.includes("pending")) return { error: "unlock-unclear" as const };

    if (!byParent) {
      const rule = member.unlockRules[0];
      if (!rule?.deviceIds.includes(device.id)) return { error: "unlock-not-allowed" as const };
      if (statuses.includes("unknown")) return { error: "unlock-unclear" as const };
      // Handyzeit addiert sich. Ein Dienst wäre nur doppelt bezahlt.
      if (category.kind === "service" && statuses.includes("confirmed")) return { error: "unlock-running" as const };
      if (minutesUntilClosed(member, now) < input.minutes) return { error: "unlock-hours" as const };
      const today = member.screenUnlocks.filter((unlock) => unlock.startsAt >= todayStart(now));
      if (usedMinutes(today, category.id) + input.minutes > rule.minutesPerDay) return { error: "unlock-limit" as const };
    }

    const unlock = await tx.screenUnlock.create({
      data: {
        familyId: actor.familyId, familyMemberId: childId, requestKey: crypto.randomUUID(), category: category.id, deviceId: device.id, minutes: input.minutes,
        services: [category.name], devices: [device.name], startsAt: now, endsAt: new Date(now.getTime() + input.minutes * MINUTE), createdAt: now,
        tasksChecked: true, status: "pending", byParent,
      },
      select: { id: true },
    });
    return { id: unlock.id };
  });
}

/** Schaltet eine gebuchte Freischaltung. Gibt zurück, ob die Eltern davon erfahren sollen. */
export async function carryOutUnlock(unlockId: string, gateway: Gateway = sendUnlock) {
  const unlock = await db.screenUnlock.findFirst({ where: { id: unlockId, status: "pending" } });
  if (!unlock?.category || !unlock.deviceId || !unlock.minutes) return false;
  const outcome = await gateway({ key: unlock.requestKey, category: unlock.category, device: unlock.deviceId, minutes: unlock.minutes }).catch(() => ({ status: "unknown" as const }));
  const data: Prisma.ScreenUnlockUpdateManyMutationInput = { status: outcome.status };
  if (outcome.status === "confirmed" && outcome.endsAt > unlock.startsAt && outcome.endsAt.getTime() < unlock.startsAt.getTime() + 24 * 60 * MINUTE) data.endsAt = outcome.endsAt;
  const { count } = await db.screenUnlock.updateMany({ where: { id: unlock.id, status: "pending" }, data });
  return count === 1 && !unlock.byParent && outcome.status !== "failed";
}

/** Nimmt die Anfrage aus dem Formular an. Kinder sind auf ihr eigenes Profil festgelegt. */
export async function startUnlock(formData: FormData) {
  const context = await requireFamilyAdminOrChild();
  const [category = "", device = ""] = (formData.get("target")?.toString() ?? "").split("|");
  const catalog = await getCatalog();
  if (!catalog) redirect("/app/unlock?error=unlock-offline");
  const result = await reserveUnlock(
    { familyId: context.family.id, childMemberId: context.childMemberId },
    { childId: formData.get("childId")?.toString() ?? "", category, device, minutes: Number(formData.get("minutes")) },
    catalog,
  );
  if ("error" in result) redirect(`/app/unlock?error=${result.error}`);
  return { id: result.id, familyId: context.family.id };
}

/** „Ja, erledigt“ vor dem Freischalten. Gibt zurück, ob die Eltern erst bestätigen müssen. */
export async function reportOwnTask(taskId: string) {
  const { family, user, childMemberId } = await requireChildContext();
  const task = (await getUnlockTasks(family.id, childMemberId))?.find((entry) => entry.id === taskId && !entry.waiting);
  if (!task) return false;
  await reportTasksDone({ familyId: family.id, userId: user.id }, childMemberId, [task.id]);
  return task.needsConfirmation;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Liest die Regeln eines Kindes. Leer oder 0 Minuten heißt: nicht erlaubt. null bei ungültigen Angaben. */
export function parseUnlockRules(formData: FormData, catalog: Catalog) {
  const unlockFrom = formData.get("unlockFrom")?.toString() ?? "";
  const unlockUntil = formData.get("unlockUntil")?.toString() ?? "";
  if (!CLOCK.test(unlockFrom) || !CLOCK.test(unlockUntil) || unlockFrom >= unlockUntil) return null;
  const rules = [];
  for (const category of catalog.categories) {
    const text = formData.get(`minutes|${category.id}`)?.toString().trim() || "0";
    const minutesPerDay = /^\d{1,3}$/.test(text) ? Number(text) : NaN;
    if (!(minutesPerDay <= 480)) return null;
    if (minutesPerDay === 0) continue;
    const deviceIds = [...new Set(formData.getAll(`device|${category.id}`).map(String))];
    if (deviceIds.length === 0 || !deviceIds.every((id) => catalog.devices.some((device) => device.id === id && device.categories.includes(category.id)))) return null;
    rules.push({ category: category.id, categoryName: category.name, deviceIds, minutesPerDay });
  }
  return { unlockFrom, unlockUntil, rules };
}

export async function saveUnlockRules(formData: FormData) {
  const { family } = await requireFamilyAdmin();
  const catalog = await getCatalog();
  if (!catalog) redirect("/app/unlock?error=unlock-offline");
  const childId = formData.get("childId")?.toString() ?? "";
  const child = await db.familyMember.findFirst({ where: { id: childId, familyId: family.id, role: "child", archivedAt: null }, select: { id: true } });
  if (!child) redirect("/app/unlock?error=invalid-child");
  const parsed = parseUnlockRules(formData, catalog);
  if (!parsed) redirect("/app/unlock?error=invalid-unlock-rules");
  const { rules, ...hours } = parsed;
  await db.$transaction([
    db.familyMember.update({ where: { id: child.id }, data: hours }),
    db.unlockRule.deleteMany({ where: { familyMemberId: child.id, category: { in: catalog.categories.map((category) => category.id) } } }),
    db.unlockRule.createMany({ data: rules.map((rule) => ({ ...rule, familyId: family.id, familyMemberId: child.id })) }),
  ]);
}

export async function getUnlockPageData(now = new Date()) {
  const context = await requireFamilyAdminOrChild();
  const isChild = context.childMemberId !== null;
  const [catalog, members] = await Promise.all([
    getCatalog(),
    db.familyMember.findMany({
      where: { familyId: context.family.id, role: "child", archivedAt: null, ...(isChild ? { id: context.childMemberId! } : {}) },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, name: true, icon: true, unlockFrom: true, unlockUntil: true, unlockRules: { orderBy: { categoryName: "asc" } },
        screenUnlocks: { where: { startsAt: { gte: todayStart(now) } }, orderBy: { startsAt: "desc" } },
      },
    }),
  ]);
  const children = await Promise.all(members.map(async ({ unlockRules, screenUnlocks, ...child }) => ({
    ...child,
    tasks: await getUnlockTasks(context.family.id, child.id, now) ?? [],
    rules: unlockRules.map((rule) => {
      const used = usedMinutes(screenUnlocks, rule.category);
      const left = Math.max(0, rule.minutesPerDay - used);
      return {
        ...rule, used, left,
        devices: catalog?.devices.filter((device) => rule.deviceIds.includes(device.id) && device.categories.includes(rule.category)) ?? [],
        durations: catalog?.durations.filter((minutes) => minutes <= Math.min(left, minutesUntilClosed(child, now))) ?? [],
      };
    }),
    unlocks: screenUnlocks.map((unlock) => ({ id: unlock.id, title: unlock.services.join(", "), devices: unlock.devices.join(", "), minutes: unlock.minutes, startsAt: unlock.startsAt, endsAt: unlock.endsAt, byParent: unlock.byParent, status: currentStatus(unlock, now) })),
    open: minutesUntilClosed(child, now) > 0,
  })));
  return { isChild, connected: gatewayConfig() !== null, catalog, children };
}

export type UnlockChild = Awaited<ReturnType<typeof getUnlockPageData>>["children"][number];
