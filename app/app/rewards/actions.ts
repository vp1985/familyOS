"use server";

import { revalidatePath } from "next/cache";
import { assignBadge, deactivateReward, createPointTransaction, createReward, redeemReward } from "@/lib/gamification";

export async function createPointTransactionAction(formData: FormData) {
  await createPointTransaction(formData);
  revalidatePath("/app", "layout");
}

export async function createRewardAction(formData: FormData) {
  await createReward(formData);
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
