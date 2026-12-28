import type { Prisma, ScreenUnlockStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireChildContext, requireFamilyAdminOrChild } from "@/lib/family-context";
import { addWallDays, fromWallTime, startOfWallDay, wallNow } from "@/lib/local-time";
import { sendUnlock, type Catalog, type Gateway } from "@/lib/unlock-gateway";
import { appUsage, limitsApps, syncAppLimits } from "@/lib/unlock-apps";
import { getActiveCatalog, isCategoryActive, unlockModules } from "@/lib/unlock-modules";
import { syncDeviceLocks } from "@/lib/unlock-locks";
import { devicesFor, ruleDevices } from "@/lib/unlock-rules";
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
export type UnlockError = "unlock-offline" | "unlock-not-allowed" | "unlock-tasks" | "unlock-hours" | "unlock-limit" | "unlock-device-limit" | "unlock-again" | "unlock-unclear" | "invalid-child" | "invalid";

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

const weekStart = (now: Date) => fromWallTime(addWallDays(startOfWallDay(wallNow(now)), -6));
const sumMinutes = (unlocks: { minutes: number | null }[]) => unlocks.reduce((sum, unlock) => sum + (unlock.minutes ?? 0), 0);

/** Ende der bestätigten Freischaltung, sonst jetzt. */
function runningUntil(unlocks: { status: ScreenUnlockStatus; endsAt: Date }[], now: Date) {
  return unlocks.reduce((latest, unlock) => unlock.status === "confirmed" && unlock.endsAt > latest ? unlock.endsAt : latest, now);
}

/** Beim ersten Mal am Tag die volle Auswahl, danach nur noch die Verlängerung. */
export function choicesFor(rule: { durations: number[]; extendDurations: number[]; timesPerDay: number | null }, times: number) {
  if (rule.timesPerDay !== null && times >= rule.timesPerDay) return [];
  return times === 0 ? rule.durations : rule.extendDurations;
}

/** Prüft alles und bucht die Minuten. Anfragen derselben Familie laufen nacheinander, weil sich Kinder Geräte teilen. */
export async function reserveUnlock(actor: UnlockActor, input: UnlockRequest, catalog: Catalog, now = new Date()): Promise<{ id: string } | { error: UnlockError }> {
  const childId = actor.childMemberId ?? input.childId;
  const byParent = actor.childMemberId === null;
  const { minutes } = input;
  if (!catalog.durations.includes(minutes)) return { error: "invalid" };
  if (!byParent) {
    const tasks = await getUnlockTasks(actor.familyId, childId, now);
    if (!tasks) return { error: "invalid-child" };
    if (tasks.length > 0) return { error: "unlock-tasks" };
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Family" WHERE "id" = ${actor.familyId} FOR NO KEY UPDATE`;
    const [category, member, unlocks, deviceLimit] = await Promise.all([
      tx.unlockCategory.findFirst({ where: { id: input.category, familyId: actor.familyId } }),
      tx.familyMember.findFirst({ where: { id: childId, familyId: actor.familyId, role: "child", archivedAt: null }, select: { unlockFrom: true, unlockUntil: true, unlockAccount: true, unlockRules: { where: { categoryId: input.category } } } }),
      tx.screenUnlock.findMany({ where: { familyId: actor.familyId, status: { not: "failed" }, OR: [{ startsAt: { gte: todayStart(now) } }, { endsAt: { gt: now } }] } }),
      tx.unlockDeviceLimit.findUnique({ where: { familyId_deviceId: { familyId: actor.familyId, deviceId: input.device } } }),
    ]);
    if (!member) return { error: "invalid-child" as const };
    const device = category && devicesFor(category, catalog).find((entry) => entry.id === input.device);
    if (!device) return { error: "invalid" as const };

    const running = unlocks.filter((unlock) => unlock.category === category.id && unlock.deviceId === device.id && unlock.endsAt > now);
    const own = running.filter((unlock) => unlock.familyMemberId === childId).map((unlock) => currentStatus(unlock, now));
    if (own.includes("pending")) return { error: "unlock-unclear" as const };
    // Was läuft, wird verlängert, egal wer es freigeschaltet hat.
    const from = runningUntil(running, now);
    const endsAt = new Date(from.getTime() + minutes * MINUTE);

    if (!byParent) {
      const rule = member.unlockRules[0];
      if (!rule || !ruleDevices(rule, category, catalog).some((entry) => entry.id === device.id)) return { error: "unlock-not-allowed" as const };
      if (own.includes("unknown")) return { error: "unlock-unclear" as const };
      const today = unlocks.filter((unlock) => unlock.startsAt >= todayStart(now) && !unlock.byParent);
      const mine = today.filter((unlock) => unlock.familyMemberId === childId && unlock.category === category.id);
      const choices = choicesFor(rule, mine.length);
      if (choices.length === 0) return { error: "unlock-again" as const };
      if (!choices.includes(minutes)) return { error: "invalid" as const };
      if (minutesUntilClosed(member, now) * MINUTE < endsAt.getTime() - now.getTime()) return { error: "unlock-hours" as const };
      if (sumMinutes(mine) + minutes > rule.minutesPerDay) return { error: "unlock-limit" as const };
      if (deviceLimit && sumMinutes(today.filter((unlock) => unlock.deviceId === device.id)) + minutes > deviceLimit.minutesPerDay) return { error: "unlock-device-limit" as const };
    }

    return tx.screenUnlock.create({
      data: {
        familyId: actor.familyId, familyMemberId: childId, requestKey: crypto.randomUUID(), category: category.id, deviceId: device.id, minutes,
        // Ein App-Limit gilt für das Kind, darum hebt es nur ein eigenes Gerät an.
        apps: device.account && device.account === member.unlockAccount ? category.apps : [],
        services: [category.name], devices: [device.name], startsAt: now, endsAt, createdAt: now, tasksChecked: true, status: "pending", byParent,
      },
      select: { id: true },
    });
  });
}

/** Schaltet eine gebuchte Freischaltung. Gibt zurück, ob die Eltern davon erfahren sollen. */
export async function carryOutUnlock(unlockId: string, gateway: Gateway = sendUnlock) {
  const unlock = await db.screenUnlock.findFirst({ where: { id: unlockId, status: "pending" } });
  if (!unlock?.category || !unlock.deviceId || !unlock.minutes) return false;
  const category = await db.unlockCategory.findFirst({ where: { id: unlock.category, familyId: unlock.familyId } });
  // Zwischen Buchen und Senden gelöscht: Es wurde nichts geschaltet.
  const outcome = !category ? { status: "failed" as const } : await gateway({ key: unlock.requestKey, services: category.services, device: unlock.deviceId, minutes: unlock.minutes, ...(unlock.apps.length > 0 ? { apps: unlock.apps } : {}) }).catch(() => ({ status: "unknown" as const }));
  const data: Prisma.ScreenUnlockUpdateManyMutationInput = { status: outcome.status };
  if (outcome.status === "confirmed" && outcome.endsAt > unlock.startsAt && outcome.endsAt.getTime() < unlock.startsAt.getTime() + 24 * 60 * MINUTE) data.endsAt = outcome.endsAt;
  const { count } = await db.screenUnlock.updateMany({ where: { id: unlock.id, status: "pending" }, data });
  return count === 1 && !unlock.byParent && outcome.status !== "failed";
}

/** Nimmt die Anfrage aus dem Formular an. Kinder sind auf ihr eigenes Profil festgelegt. */
export async function startUnlock(formData: FormData) {
  const context = await requireFamilyAdminOrChild();
  const [category = "", device = ""] = (formData.get("target")?.toString() ?? "").split("|");
  const catalog = await getActiveCatalog(context.family);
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

/** Freigeschaltete Minuten je Kategorie, heute und in den letzten 7 Tagen. Die Namen gelten von damals. */
export function unlockStats(unlocks: { category: string | null; services: string[]; minutes: number | null; startsAt: Date; status: ScreenUnlockStatus }[], now = new Date()) {
  const today = todayStart(now);
  const rows = new Map<string, { id: string; name: string; today: number; week: number }>();
  for (const unlock of unlocks) {
    if (!unlock.category || !unlock.minutes || unlock.status === "failed" || unlock.startsAt < weekStart(now) || unlock.startsAt > now) continue;
    const row = rows.get(unlock.category) ?? { id: unlock.category, name: unlock.services.join(", "), today: 0, week: 0 };
    row.week += unlock.minutes;
    if (unlock.startsAt >= today) row.today += unlock.minutes;
    rows.set(unlock.category, row);
  }
  return [...rows.values()].sort((a, b) => b.week - a.week);
}

export async function getUnlockPageData(now = new Date()) {
  const context = await requireFamilyAdminOrChild();
  const modules = unlockModules(context.family);
  if (!modules.any) redirect("/app");
  const isChild = context.childMemberId !== null;
  const familyId = context.family.id;
  const [catalog, allCategories, limits, members, unlocks] = await Promise.all([
    getActiveCatalog(context.family),
    db.unlockCategory.findMany({ where: { familyId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    db.unlockDeviceLimit.findMany({ where: { familyId } }),
    db.familyMember.findMany({
      where: { familyId, role: "child", archivedAt: null, ...(isChild ? { id: context.childMemberId! } : {}) },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, icon: true, unlockFrom: true, unlockUntil: true, unlockAccount: true, unlockRules: true },
    }),
    db.screenUnlock.findMany({ where: { familyId, OR: [{ startsAt: { gte: weekStart(now) } }, { endsAt: { gt: now } }] }, orderBy: { startsAt: "desc" } }),
  ]);
  const categories = allCategories.filter((category) => isCategoryActive(category, modules));
  const today = unlocks.filter((unlock) => unlock.startsAt >= todayStart(now));
  // Sieht ein Kind die Seite, ist nur sein Profil geladen. Abgeglichen wird deshalb nur bei den Eltern.
  const [appsPending, locksPending] = catalog && !isChild ? await Promise.all([syncAppLimits(members, categories, catalog), syncDeviceLocks(members, categories, catalog)]) : [[], []];
  const booked = today.filter((unlock) => !unlock.byParent && unlock.status !== "failed");

  const children = await Promise.all(members.map(async ({ unlockRules, ...child }) => {
    const open = minutesUntilClosed(child, now);
    const rules = categories.flatMap((category) => {
      const rule = unlockRules.find((entry) => entry.categoryId === category.id);
      if (!rule) return [];
      const mine = booked.filter((unlock) => unlock.familyMemberId === child.id && unlock.category === category.id);
      const used = sumMinutes(mine);
      const left = Math.max(0, rule.minutesPerDay - used);
      const devices = (catalog ? ruleDevices(rule, category, catalog) : []).map((device) => {
        const running = runningUntil(unlocks.filter((unlock) => unlock.category === category.id && unlock.deviceId === device.id && unlock.endsAt > now), now);
        const limit = limits.find((entry) => entry.deviceId === device.id);
        const deviceLeft = limit ? limit.minutesPerDay - sumMinutes(booked.filter((unlock) => unlock.deviceId === device.id)) : Infinity;
        const most = Math.min(left, deviceLeft, open - (running.getTime() - now.getTime()) / MINUTE);
        return { id: device.id, name: device.name, runningUntil: running > now ? running : null, durations: choicesFor(rule, mine.length).filter((minutes) => minutes <= most) };
      });
      return [{ ...rule, categoryName: category.name, used, left, devices, limitsApps: catalog !== null && limitsApps(rule, category, child.unlockAccount, catalog) }];
    });
    return {
      ...child, rules, open: open > 0,
      tasks: await getUnlockTasks(familyId, child.id, now) ?? [],
      stats: unlockStats(unlocks.filter((unlock) => unlock.familyMemberId === child.id), now),
      usage: appUsage(categories, catalog?.accounts.find((account) => account.id === child.unlockAccount)),
      unlocks: today.filter((unlock) => unlock.familyMemberId === child.id).map((unlock) => ({ id: unlock.id, title: unlock.services.join(", "), devices: unlock.devices.join(", "), minutes: unlock.minutes, startsAt: unlock.startsAt, endsAt: unlock.endsAt, byParent: unlock.byParent, status: currentStatus(unlock, now) })),
    };
  }));
  return {
    isChild, catalog, children, appsPending, locksPending,
    categories: categories.map((category) => ({ id: category.id, name: category.name, services: category.services, apps: category.apps, devices: catalog ? devicesFor(category, catalog) : [] })),
    limits: Object.fromEntries(limits.map((limit) => [limit.deviceId, limit.minutesPerDay])),
  };
}

type UnlockPageData = Awaited<ReturnType<typeof getUnlockPageData>>;
export type UnlockChild = UnlockPageData["children"][number];
export type UnlockCategoryView = UnlockPageData["categories"][number];
