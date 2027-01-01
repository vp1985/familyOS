import { getBirthdays } from "@/lib/birthdays";
import { db } from "@/lib/db";
import { requireEverydayContext, requireFamilyAdmin, requireFamilyAdminOrChild } from "@/lib/family-context";
import { addWallDays, endOfWallDay, startOfWallDay, wallNow } from "@/lib/local-time";
import { mealDetail } from "@/lib/meal-planner";
import { refreshTaskSeries } from "@/lib/tasks";
import { getNextSchool } from "@/lib/timetable";
import { countOpenWorkReviews } from "@/lib/work-account";
import { formatCents } from "@/lib/money";
import { usesUnlockTasks } from "@/lib/unlock-modules";
import { getTodayUnlocks } from "@/lib/unlocks";
import { getWeekTrainings } from "@/lib/trainings";

export type DashboardConsequence = {
  id: string;
  title: string;
  memberName: string;
};

export type DashboardMoneyActivity = {
  id?: string;
  type?: "money";
  title: string;
  memberName: string;
  amountCents: number;
};

export type DashboardPointActivity = {
  id?: string;
  type?: "points";
  reason?: string;
  title?: string;
  memberName: string;
  points: number;
};

export type DashboardActivity =
  | (DashboardMoneyActivity & { id: string; type: "money" })
  | (DashboardPointActivity & { id: string; type: "points"; title: string });

export type PointLeader = {
  member: { id: string; name: string; icon?: string | null };
  points: number;
};

export type DashboardTaskItem = {
  id: string;
  title: string;
  memberName: string;
  dueAt: Date | null;
};

export type DashboardConfirmationItem = {
  id: string;
  title: string;
  memberName: string;
  doneAt: Date | null;
};

export type DashboardCalendarItem = {
  id: string;
  title: string;
  memberName: string;
  startsAt: Date;
  allDay?: boolean;
  endsAt?: Date | null;
};

export type KidsTaskInput = {
  id: string;
  title: string;
  familyMemberId: string;
  dueAt: Date | null;
  status: string;
  drachmenReward: number | null;
  xpReward: number | null;
  moneyRewardCents: number | null;
  badgeRewardTitle: string | null;
  subtasks?: string[];
  fixedAmountCents?: number | null;
  hourlyRateCents?: number | null;
  timerRunning?: boolean;
};

export type KidsMemberInput = {
  id: string;
  name: string;
  icon?: string | null;
};

export function buildKidsTaskView(input: { members: KidsMemberInput[]; tasks: KidsTaskInput[]; now: Date }) {
  const todayKey = input.now.toISOString().slice(0, 10);
  const visibleTasks = input.tasks
    .filter((task) => ["open", "in_progress"].includes(task.status))
    .filter((task) => !task.dueAt || task.dueAt.toISOString().slice(0, 10) <= todayKey)
    .sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0));

  const children = input.members.map((member) => ({
    ...member,
    tasks: visibleTasks
      .filter((task) => task.familyMemberId === member.id)
      .map((task) => ({
        ...task,
        rewardLabels: [
          task.drachmenReward ? `${task.drachmenReward} Drachmen` : null,
          task.xpReward ? `${task.xpReward} XP` : null,
          task.moneyRewardCents ? formatCents(task.moneyRewardCents) : null,
          task.fixedAmountCents ? `${formatCents(task.fixedAmountCents)} Lohn` : null,
          task.hourlyRateCents ? `${formatCents(task.hourlyRateCents)} pro Stunde` : null,
          task.badgeRewardTitle ? `Badge ${task.badgeRewardTitle}` : null,
        ].filter((label): label is string => Boolean(label)),
      })),
  }));

  return {
    children,
    totalOpenTasks: children.reduce((sum, child) => sum + child.tasks.length, 0),
  };
}

export async function getKidsTaskData() {
  const context = await requireFamilyAdminOrChild();
  const childId = context.childMemberId;
  const now = wallNow();
  await refreshTaskSeries(context.family.id);

  const [members, tasks] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id, role: "child", ...(childId ? { id: childId } : {}) }, orderBy: [{ createdAt: "asc" }] }),
    db.taskOccurrence.findMany({
      where: { familyId: context.family.id, ...(childId ? { familyMemberId: childId } : {}), member: { archivedAt: null }, status: { in: ["open", "in_progress"] }, OR: [{ dueAt: null }, { dueAt: { lte: endOfWallDay(now) } }] },
      include: { subtasks: { orderBy: { position: "asc" } }, timeEntries: { where: { status: { in: ["RUNNING", "PAUSED"] } }, select: { id: true } } },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  return {
    context,
    view: buildKidsTaskView({
      members,
      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.titleSnapshot,
        familyMemberId: task.familyMemberId,
        dueAt: task.dueAt,
        status: task.status,
        drachmenReward: task.drachmenReward,
        xpReward: task.xpReward,
        moneyRewardCents: task.moneyRewardCents,
        badgeRewardTitle: task.badgeRewardTitle,
        subtasks: task.subtasks.map((subtask) => subtask.titleSnapshot),
        fixedAmountCents: task.fixedAmountCents,
        hourlyRateCents: task.hourlyRateCents,
        timerRunning: task.timeEntries.length > 0,
      })),
      now,
    }),
  };
}

export function sortPointLeaders(leaders: PointLeader[]) {
  return [...leaders].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return a.member.name.localeCompare(b.member.name, "de");
  });
}

export function buildTodayAgenda(input: {
  now: Date;
  openTasks: DashboardTaskItem[];
  pendingConfirmations: DashboardConfirmationItem[];
  upcomingEvents: DashboardCalendarItem[];
}) {
  const todayKey = input.now.toISOString().slice(0, 10);
  const todayTasks = [...input.openTasks]
    .filter((task) => !task.dueAt || task.dueAt.toISOString().slice(0, 10) <= todayKey)
    .sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0))
    .slice(0, 5);

  const pendingConfirmations = [...input.pendingConfirmations]
    .sort((a, b) => (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0))
    .slice(0, 5);

  const upcomingEvents = [...input.upcomingEvents]
    .filter((event) => event.allDay || (event.endsAt ?? event.startsAt) >= input.now)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .slice(0, 5);

  return {
    todayTasks,
    pendingConfirmations,
    upcomingEvents,
    nextEvent: upcomingEvents.find((event) => event.startsAt >= input.now) ?? upcomingEvents[0] ?? null,
    totalActionCount: todayTasks.length + pendingConfirmations.length,
  };
}

function signedPoints(points: number) {
  return `${points > 0 ? "+" : ""}${points} Punkte`;
}

export function formatActivityLine(activity: DashboardMoneyActivity | DashboardPointActivity) {
  if ("amountCents" in activity) {
    const amount = `${activity.amountCents > 0 ? "+" : ""}${formatCents(activity.amountCents)}`;
    return `${activity.memberName} · ${activity.title} · ${amount}`;
  }

  return `${activity.memberName} · ${activity.title ?? activity.reason ?? "Punkte"} · ${signedPoints(activity.points)}`;
}

function interleaveRecentActivities({
  money,
  points,
  limit,
}: {
  money: DashboardMoneyActivity[];
  points: DashboardPointActivity[];
  limit: number;
}) {
  const activities: DashboardActivity[] = [];
  const maxLength = Math.max(money.length, points.length);

  for (let index = 0; index < maxLength && activities.length < limit; index += 1) {
    const moneyItem = money[index];
    if (moneyItem && activities.length < limit) {
      activities.push({ ...moneyItem, id: `money-${moneyItem.id ?? index}`, type: "money" });
    }

    const pointItem = points[index];
    if (pointItem && activities.length < limit) {
      activities.push({
        ...pointItem,
        id: `points-${pointItem.id ?? index}`,
        type: "points",
        title: pointItem.title ?? pointItem.reason ?? "Punkte",
      });
    }
  }

  return activities;
}

export function buildDashboardSummary(input: {
  childCount: number;
  familyMemberCount: number;
  totalFinanceCents: number;
  activeConsequences: DashboardConsequence[];
  activeProjectCount: number;
  activeRuleCount: number;
  todayOpenTaskCount?: number;
  totalPoints: number;
  recentMoneyTransactions: DashboardMoneyActivity[];
  recentPointTransactions: DashboardPointActivity[];
}) {
  return {
    stats: {
      children: input.childCount,
      familyMembers: input.familyMemberCount,
      totalFinanceCents: input.totalFinanceCents,
      activeConsequences: input.activeConsequences.length,
      activeProjects: input.activeProjectCount,
      activeRules: input.activeRuleCount,
      ...(input.todayOpenTaskCount !== undefined ? { todayOpenTasks: input.todayOpenTaskCount } : {}),
      totalPoints: input.totalPoints,
    },
    recentActivity: interleaveRecentActivities({
      money: input.recentMoneyTransactions,
      points: input.recentPointTransactions,
      limit: 4,
    }),
  };
}

export async function getDashboardData() {
  const context = await requireFamilyAdmin();

  await refreshTaskSeries(context.family.id);
  const now = wallNow();
  const today = endOfWallDay(now);

  const [
    members,
    financeAccounts,
    activeConsequences,
    activeProjectCount,
    activeRuleCount,
    todayOpenTaskCount,
    openTasks,
    pendingConfirmations,
    upcomingEvents,
    pointTransactions,
    recentMoneyTransactions,
    recentPointTransactions,
    badges,
  ] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId: context.family.id }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    db.financeAccount.findMany({ where: { familyId: context.family.id, member: { archivedAt: null } } }),
    db.consequence.findMany({
      where: { familyId: context.family.id, status: "active", member: { archivedAt: null } },
      include: { member: true },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    db.project.count({ where: { familyId: context.family.id, status: "active" } }),
    db.rule.count({ where: { familyId: context.family.id, isActive: true } }),
    db.taskOccurrence.count({ where: { familyId: context.family.id, member: { archivedAt: null }, status: { in: ["open", "in_progress"] }, dueAt: { lte: today } } }),
    db.taskOccurrence.findMany({
      where: { familyId: context.family.id, member: { archivedAt: null }, status: { in: ["open", "in_progress"] }, dueAt: { lte: today } },
      include: { member: true },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      take: 5,
    }),
    db.taskOccurrence.findMany({
      where: { familyId: context.family.id, status: "done", member: { archivedAt: null } },
      include: { member: true },
      orderBy: [{ doneAt: "desc" }, { updatedAt: "desc" }],
      take: 5,
    }),
    getTodayEvents(context.family.id, now),
    db.pointTransaction.groupBy({ by: ["familyMemberId"], where: { familyId: context.family.id, member: { archivedAt: null } }, _sum: { points: true } }),
    db.moneyTransaction.findMany({
      where: { familyId: context.family.id },
      include: { member: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    db.pointTransaction.findMany({
      where: { familyId: context.family.id },
      include: { member: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    db.badgeAssignment.findMany({
      where: { familyId: context.family.id },
      include: { member: true },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  const pointsByMember = new Map(pointTransactions.map((row) => [row.familyMemberId, row._sum.points ?? 0]));
  const totalPoints = [...pointsByMember.values()].reduce((sum, points) => sum + points, 0);
  const pointLeaders = sortPointLeaders(
    members
      .filter((member) => member.role === "child")
      .map((member) => ({
        member,
        points: pointsByMember.get(member.id) ?? 0,
      })),
  ).slice(0, 3);

  const summary = buildDashboardSummary({
    childCount: members.filter((member) => member.role === "child").length,
    familyMemberCount: members.length,
    totalFinanceCents: financeAccounts.reduce((sum, account) => sum + account.balanceCents, 0),
    activeConsequences: activeConsequences.map((consequence) => ({ id: consequence.id, title: consequence.title, memberName: consequence.member.name })),
    activeProjectCount,
    activeRuleCount,
    todayOpenTaskCount,
    totalPoints,
    recentMoneyTransactions: recentMoneyTransactions.map((transaction) => ({
      id: transaction.id,
      title: transaction.title,
      memberName: transaction.member.name,
      amountCents: transaction.amountCents,
    })),
    recentPointTransactions: recentPointTransactions.map((transaction) => ({
      id: transaction.id,
      title: transaction.reason,
      memberName: transaction.member.name,
      points: transaction.points,
    })),
  });

  const agenda = buildTodayAgenda({
    now,
    openTasks: openTasks.map((task) => ({ id: task.id, title: task.titleSnapshot, memberName: task.member.name, dueAt: task.dueAt })),
    pendingConfirmations: pendingConfirmations.map((task) => ({ id: task.id, title: task.titleSnapshot, memberName: task.member.name, doneAt: task.doneAt })),
    upcomingEvents: upcomingEvents.map((event) => ({ id: event.id, title: event.title, memberName: event.member?.name ?? "Familie", startsAt: event.startsAt, endsAt: event.endsAt, allDay: event.allDay })),
  });

  return {
    context,
    members,
    activeConsequences,
    badges,
    pointLeaders,
    summary,
    agenda,
    birthdays: await getBirthdays(context.family.id),
    meals: await getTodayMeals(context.family.id, now),
    shoppingCount: await countOpenShoppingItems(context.family.id),
    school: await getNextSchool(context.family.id, context.family.holidayState),
    workReviews: await countOpenWorkReviews(context.family.id),
    trainings: await getWeekTrainings(context.family.id),
    unlocks: await usesUnlockTasks(context.family) ? await getTodayUnlocks(context.family.id) : [],
  };
}

function getTodayEvents(familyId: string, now: Date) {
  const start = startOfWallDay(now);
  return db.calendarEvent.findMany({
    where: { familyId, startsAt: { lt: addWallDays(start, 1) }, OR: [{ startsAt: { gte: start } }, { endsAt: { gt: start } }] },
    include: { member: true },
    orderBy: { startsAt: "asc" },
  });
}

function countOpenShoppingItems(familyId: string) {
  return db.shoppingItem.count({ where: { familyId, checkedAt: null } });
}

async function getTodayMeals(familyId: string, now: Date) {
  const start = startOfWallDay(now);
  const meals = await db.mealPlanEntry.findMany({
    where: { familyId, plannedDate: { gte: start, lt: addWallDays(start, 1) } },
    orderBy: { mealKind: "asc" },
    include: { member: { select: { name: true } }, cook: { select: { name: true } } },
  });
  return meals.map((meal) => ({ id: meal.id, dishName: meal.dishName, detail: mealDetail(meal) }));
}

/** Startseite für Betreuer: nur der heutige Alltag, ohne Geld, Punkte und Folgen. */
export async function getCaregiverDashboardData() {
  const context = await requireEverydayContext(["owner", "admin", "viewer"]);
  await refreshTaskSeries(context.family.id);
  const now = wallNow();
  const [tasks, events, birthdays, meals, shoppingCount, school] = await Promise.all([
    db.taskOccurrence.findMany({
      where: { familyId: context.family.id, member: { archivedAt: null }, status: { in: ["open", "in_progress"] }, dueAt: { lte: endOfWallDay(now) } },
      select: { id: true, titleSnapshot: true, dueAt: true, member: { select: { name: true, icon: true } } },
      orderBy: { dueAt: "asc" },
    }),
    getTodayEvents(context.family.id, now),
    getBirthdays(context.family.id),
    getTodayMeals(context.family.id, now),
    countOpenShoppingItems(context.family.id),
    getNextSchool(context.family.id, context.family.holidayState),
  ]);
  return { context, tasks, events, birthdays, meals, shoppingCount, school };
}
