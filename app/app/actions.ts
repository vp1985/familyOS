"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completeTaskOccurrence, updateTaskOccurrenceStatus } from "@/lib/tasks";
import { announceTask } from "@/lib/push-events";

function readOccurrenceId(formData: FormData) {
  const occurrenceId = formData.get("occurrenceId")?.toString();
  if (!occurrenceId) redirect("/app?error=invalid-task");
  return occurrenceId;
}

export async function markDashboardTaskDoneAction(formData: FormData) {
  const occurrenceId = readOccurrenceId(formData);
  await completeTaskOccurrence(occurrenceId);
  await announceTask(occurrenceId);
  revalidatePath("/app", "layout");
  redirect("/app");
}

export async function confirmDashboardTaskAction(formData: FormData) {
  const occurrenceId = readOccurrenceId(formData);
  await updateTaskOccurrenceStatus(occurrenceId, "confirmed");
  await announceTask(occurrenceId);
  revalidatePath("/app", "layout");
  redirect("/app");
}
