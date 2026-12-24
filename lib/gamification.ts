import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireEverydayContext, requireFamilyAdmin } from "@/lib/family-context";
import { requireOneChanged } from "@/lib/owned-record";

const pointTransactionInputSchema = z.object({
  familyMemberId: z.string().trim().min(1),
  reason: z.string().trim().min(2),
  points: z.coerce.number().int().refine((value) => value !== 0),
});

const rewardInputSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  costPoints: z.coerce.number().int().positive(),
});

const rewardRedemptionInputSchema = z.object({
  rewardId: z.string().trim().min(1),
  familyMemberId: z.string().trim().min(1),
});

const badgeAssignmentInputSchema = z.object({
  familyMemberId: z.string().trim().min(1),
  title: z.string().trim().min(2),
  icon: z.string().trim().optional(),
  description: z.string().trim().optional(),
  visibility: z.enum(["private", "family"]).default("private"),
  tone: z.enum(["positive", "negative"]).default("positive"),
});

type InvalidInput = { success: false };

type PointLike = { points: number };

function invalid(): InvalidInput {
  return { success: false };
}

export function isInvalidInput<T>(input: T | InvalidInput): input is InvalidInput {
  return typeof input === "object" && input !== null && "success" in input && input.success === false;
}

export function calculatePointBalance(transactions: PointLike[]) {
  return transactions.reduce((sum, transaction) => sum + transaction.points, 0);
}

export function parsePointTransactionInput(input: {
  familyMemberId?: string;
  reason?: string;
  points?: string | number;
}) {
  const parsed = pointTransactionInputSchema.safeParse(input);
  if (!parsed.success) return invalid();
  return parsed.data;
}

export function parseRewardInput(input: { title?: string; description?: string; costPoints?: string | number }) {
  const parsed = rewardInputSchema.safeParse(input);
  if (!parsed.success) return invalid();
  return {
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    costPoints: parsed.data.costPoints,
  };
}

export function parseRewardRedemptionInput(input: { rewardId?: string; familyMemberId?: string }) {
  const parsed = rewardRedemptionInputSchema.safeParse(input);
  if (!parsed.success) return invalid();
  return parsed.data;
}

export function parseBadgeAssignmentInput(input: {
  familyMemberId?: string;
  title?: string;
  icon?: string;
  description?: string;
  visibility?: "private" | "family";
  tone?: "positive" | "negative";
}) {
  const parsed = badgeAssignmentInputSchema.safeParse(input);
  if (!parsed.success || parsed.data.tone !== "positive") return invalid();
  return {
    familyMemberId: parsed.data.familyMemberId,
    title: parsed.data.title,
    icon: parsed.data.icon || "🏅",
    description: parsed.data.description ?? "",
    visibility: parsed.data.visibility,
  };
}

export function shouldShowBadgeToFamily(
  family: { showPositiveBadgesToFamily: boolean },
  badge: { visibleToFamily: boolean; isPositive: boolean },
) {
  return family.showPositiveBadgesToFamily && badge.visibleToFamily && badge.isPositive;
}

async function getPointBalances(familyId: string) {
  const sums = await db.pointTransaction.groupBy({ by: ["familyMemberId"], where: { familyId }, _sum: { points: true } });
  return new Map(sums.map((row) => [row.familyMemberId, row._sum.points ?? 0]));
}

export async function getGamificationPageData() {
  const context = await requireEverydayContext(["owner", "admin", "child"]);
  const ownId = context.childMemberId;
  const familyId = context.family.id;
  const [members, pointBalances, xpSums, pointTransactions, rewards, redemptions, allBadges] = await Promise.all([
    db.familyMember.findMany({ where: { archivedAt: null, familyId, role: "child" }, orderBy: { createdAt: "asc" } }),
    getPointBalances(familyId),
    db.xpTransaction.groupBy({ by: ["familyMemberId"], where: { familyId }, _sum: { xp: true } }),
    db.pointTransaction.findMany({ where: { familyId, member: { archivedAt: null }, ...(ownId ? { familyMemberId: ownId } : {}) }, include: { member: true }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.reward.findMany({ where: { familyId, isActive: true }, orderBy: { costPoints: "asc" } }),
    db.rewardRedemption.findMany({ where: { familyId, ...(ownId ? { familyMemberId: ownId } : {}) }, include: { member: true, reward: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.badgeAssignment.findMany({ where: { familyId, member: { archivedAt: null } }, include: { member: true }, orderBy: { createdAt: "desc" } }),
  ]);
  // Kinder sehen von Geschwistern nur Badges, die für die Familie freigegeben sind.
  const badges = ownId
    ? allBadges.filter((badge) => badge.familyMemberId === ownId || shouldShowBadgeToFamily(context.family, badge))
    : allBadges;
  const xpByMember = new Map(xpSums.map((row) => [row.familyMemberId, row._sum.xp ?? 0]));

  const balances = members
    .map((member) => ({
      member,
      points: pointBalances.get(member.id) ?? 0,
      // XP gehören nicht zu dem, was Geschwister voneinander sehen.
      xp: !ownId || ownId === member.id ? xpByMember.get(member.id) ?? 0 : null,
      badges: badges.filter((badge) => badge.familyMemberId === member.id),
    }))
    .sort((a, b) => b.points - a.points || a.member.name.localeCompare(b.member.name, "de"));

  return { context, members, balances, pointTransactions, rewards, redemptions };
}

async function requireMember(familyId: string, familyMemberId: string) {
  return db.familyMember.findFirst({ where: { archivedAt: null, role: "child", id: familyMemberId, familyId } });
}

export async function createPointTransaction(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parsePointTransactionInput({
    familyMemberId: formData.get("familyMemberId")?.toString(),
    reason: formData.get("reason")?.toString(),
    points: formData.get("points")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect("/app/rewards?error=invalid-points");
  const member = await requireMember(context.family.id, parsed.familyMemberId);
  if (!member) redirect("/app/rewards?error=invalid-member");

  await db.pointTransaction.create({
    data: { familyId: context.family.id, familyMemberId: parsed.familyMemberId, points: parsed.points, reason: parsed.reason, createdByUserId: context.user.id },
  });
}

export async function saveReward(formData: FormData, rewardId?: string) {
  const context = await requireFamilyAdmin();
  const parsed = parseRewardInput({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    costPoints: formData.get("costPoints")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect("/app/rewards?error=invalid-reward");

  const data = { title: parsed.title, description: parsed.description || null, costPoints: parsed.costPoints };
  if (rewardId) {
    requireOneChanged(await db.reward.updateMany({ where: { id: rewardId, familyId: context.family.id, isActive: true }, data }), "/app/rewards");
    return;
  }
  await db.reward.create({ data: { ...data, familyId: context.family.id, createdByUserId: context.user.id } });
}

export async function redeemReward(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parseRewardRedemptionInput({
    rewardId: formData.get("rewardId")?.toString(),
    familyMemberId: formData.get("familyMemberId")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect("/app/rewards?error=invalid-redemption");

  const [member, reward] = await Promise.all([
    requireMember(context.family.id, parsed.familyMemberId),
    db.reward.findFirst({ where: { id: parsed.rewardId, familyId: context.family.id, isActive: true } }),
  ]);
  if (!member || !reward) redirect("/app/rewards?error=invalid-redemption-context");

  const redeemed = await db.$transaction(async (tx) => {
    // Profil sperren, damit zwei gleichzeitige Einlösungen nicht dieselben Punkte ausgeben.
    await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${member.id} FOR UPDATE`;
    const balance = await tx.pointTransaction.aggregate({ where: { familyId: context.family.id, familyMemberId: member.id }, _sum: { points: true } });
    if ((balance._sum.points ?? 0) < reward.costPoints) return false;
    await tx.rewardRedemption.create({ data: { familyId: context.family.id, rewardId: reward.id, familyMemberId: member.id, costPoints: reward.costPoints, createdByUserId: context.user.id } });
    await tx.pointTransaction.create({ data: { familyId: context.family.id, familyMemberId: member.id, points: -reward.costPoints, reason: `Belohnung eingelöst: ${reward.title}`, createdByUserId: context.user.id } });
    return true;
  });
  if (!redeemed) redirect("/app/rewards?error=not-enough-points");
}

export async function deactivateReward(rewardId: string) {
  const context = await requireFamilyAdmin();
  await db.reward.updateMany({ where: { id: rewardId, familyId: context.family.id }, data: { isActive: false } });
}

export async function assignBadge(formData: FormData) {
  const context = await requireFamilyAdmin();
  const parsed = parseBadgeAssignmentInput({
    familyMemberId: formData.get("familyMemberId")?.toString(),
    title: formData.get("badgeTitle")?.toString(),
    icon: formData.get("icon")?.toString(),
    description: formData.get("badgeDescription")?.toString(),
    visibility: formData.get("visibility")?.toString() === "family" ? "family" : "private",
  });
  if (isInvalidInput(parsed)) redirect("/app/rewards?error=invalid-badge");
  const member = await requireMember(context.family.id, parsed.familyMemberId);
  if (!member) redirect("/app/rewards?error=invalid-member");

  await db.badgeAssignment.create({
    data: {
      familyId: context.family.id,
      familyMemberId: parsed.familyMemberId,
      title: parsed.title,
      icon: parsed.icon,
      description: parsed.description || null,
      isPositive: true,
      visibleToFamily: parsed.visibility === "family",
      createdByUserId: context.user.id,
    },
  });
}

export async function deleteBadge(badgeId: string) {
  const context = await requireFamilyAdmin();
  requireOneChanged(await db.badgeAssignment.deleteMany({ where: { id: badgeId, familyId: context.family.id } }), "/app/rewards");
}
