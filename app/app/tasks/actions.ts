"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { completeTaskOccurrence, createTaskTemplate, deleteTaskOccurrence, endTaskSeries, updateTaskOccurrenceStatus, updateTaskTemplate, type TaskStatus } from "@/lib/tasks";
import { announceTask } from "@/lib/push-events";

export async function createTaskTemplateAction(formData: FormData) {
  await createTaskTemplate(formData);
  revalidatePath("/app", "layout");
  redirect("/app/tasks");
}

/** Auch vom Ziehen im Board aufgerufen, daher ohne Weiterleitung. */
export async function moveTaskAction(occurrenceId: string, status: TaskStatus) {
  await updateTaskOccurrenceStatus(occurrenceId, status);
  await announceTask(occurrenceId);
  revalidatePath("/app", "layout");
}

export async function doneTaskOccurrenceAction(occurrenceId: string) {
  await completeTaskOccurrence(occurrenceId);
  await announceTask(occurrenceId);
  revalidatePath("/app", "layout");
}

export async function confirmTaskOccurrenceAction(occurrenceId: string) {
  await moveTaskAction(occurrenceId, "confirmed");
}

export async function deleteTaskOccurrenceAction(occurrenceId: string) {
  await deleteTaskOccurrence(occurrenceId);
  revalidatePath("/app", "layout");
}

export async function endTaskSeriesAction(occurrenceId: string) {
  await endTaskSeries(occurrenceId);
  revalidatePath("/app", "layout");
}

export async function updateTaskTemplateAction(templateId: string, formData: FormData) {
  await updateTaskTemplate(templateId, formData);
  revalidatePath("/app", "layout");
  redirect("/app/tasks");
}
