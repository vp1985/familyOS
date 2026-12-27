"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { announceTask, carryOutAndAnnounceUnlock } from "@/lib/push-events";
import { reportOwnTask, saveUnlockRules, startUnlock } from "@/lib/screen-time";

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

export async function saveUnlockRulesAction(formData: FormData) {
  await saveUnlockRules(formData);
  revalidatePath("/app/unlock");
  redirect("/app/unlock");
}
