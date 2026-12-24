"use server";

import { revalidatePath } from "next/cache";
import { assignBadge, deactivateReward, createPointTransaction, deleteBadge, redeemReward, saveReward } from "@/lib/gamification";

export async function createPointTransactionAction(formData: FormData) {
  await createPointTransaction(formData);
  revalidatePath("/app", "layout");
}

export async function createRewardAction(formData: FormData) {
  await saveReward(formData);
  revalidatePath("/app/rewards");
}

export async function redeemRewardAction(formData: FormData) {
  await redeemReward(formData);
  revalidatePath("/app", "layout");
}

export async function assignBadgeAction(formData: FormData) {
  await assignBadge(formData);
  revalidatePath("/app", "layout");
}

export async function deactivateRewardAction(rewardId: string) {
  await deactivateReward(rewardId);
  revalidatePath("/app/rewards");
}

export async function updateRewardAction(rewardId: string, formData: FormData) {
  await saveReward(formData, rewardId);
  revalidatePath("/app/rewards");
}

export async function deleteBadgeAction(badgeId: string) {
  await deleteBadge(badgeId);
  revalidatePath("/app", "layout");
}
