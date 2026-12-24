"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completeTaskOccurrence, updateTaskOccurrenceStatus } from "@/lib/tasks";

function readOccurrenceId(formData: FormData) {
  const occurrenceId = formData.get("occurrenceId")?.toString();
  if (!occurrenceId) redirect("/app?error=invalid-task");
  return occurrenceId;
}

export async function markDashboardTaskDoneAction(formData: FormData) {
  await completeTaskOccurrence(readOccurrenceId(formData));
  revalidatePath("/app", "layout");
  redirect("/app");
}

export async function confirmDashboardTaskAction(formData: FormData) {
  await updateTaskOccurrenceStatus(readOccurrenceId(formData), "confirmed");
  revalidatePath("/app", "layout");
  redirect("/app");
}
