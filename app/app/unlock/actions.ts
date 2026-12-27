"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { announceTask, carryOutAndAnnounceUnlock } from "@/lib/push-events";
import { reportOwnTask, startUnlock } from "@/lib/screen-time";
import { addSuggestedCategories, deleteUnlockCategory, saveDeviceLimits, saveUnlockCategory, saveUnlockRules } from "@/lib/unlock-rules";

export async function startUnlockAction(formData: FormData) {
  const { id, familyId } = await startUnlock(formData);
  carryOutAndAnnounceUnlock(familyId, id);
  revalidatePath("/app", "layout");
  redirect("/app/unlock");
}

export async function reportOwnTaskAction(taskId: string) {
  // Reicht die Meldung, erfahren es die Eltern zusammen mit der Freischaltung.
  if (await reportOwnTask(taskId)) await announceTask(taskId);
  revalidatePath("/app", "layout");
}

function saved(): never {
  revalidatePath("/app/unlock");
  redirect("/app/unlock");
}

export async function saveUnlockRulesAction(formData: FormData) {
  await saveUnlockRules(formData);
  saved();
}

export async function saveUnlockCategoryAction(formData: FormData) {
  await saveUnlockCategory(formData);
  saved();
}

export async function deleteUnlockCategoryAction(categoryId: string) {
  await deleteUnlockCategory(categoryId);
  saved();
}

export async function addSuggestedCategoriesAction() {
  await addSuggestedCategories();
  saved();
}

export async function saveDeviceLimitsAction(formData: FormData) {
  await saveDeviceLimits(formData);
  saved();
}
