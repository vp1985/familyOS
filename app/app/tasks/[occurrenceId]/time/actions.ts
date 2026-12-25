"use server";

import { revalidatePath } from "next/cache";
import { requireFamilyActor } from "@/lib/family-context";
import { announceTime } from "@/lib/push-events";
import { runOrRedirect } from "@/lib/task-time-errors";
import { applyExpectedDuration } from "@/lib/task-time-statistics";
import { addManualTaskTime, applyTimerAction, startTaskTime } from "@/lib/task-time-store";

const timePath = (occurrenceId: string) => `/app/tasks/${occurrenceId}/time`;

export async function startTimerAction(occurrenceId: string) {
  const actor = await requireFamilyActor();
  await runOrRedirect(timePath(occurrenceId), () => startTaskTime(actor, occurrenceId));
  revalidatePath("/app", "layout");
}

export async function timerAction(occurrenceId: string, entryId: string, action: "PAUSE" | "RESUME" | "COMPLETE" | "CANCEL", formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(timePath(occurrenceId), () => applyTimerAction(actor, entryId, action, formData.get("reason")?.toString()));
  if (action === "COMPLETE") announceTime(actor, entryId);
  revalidatePath("/app", "layout");
}

export async function addManualTimeAction(occurrenceId: string, formData: FormData) {
  const actor = await requireFamilyActor();
  const entryId = await runOrRedirect(timePath(occurrenceId), () => addManualTaskTime(actor, occurrenceId, {
    startedAt: formData.get("startedAt")?.toString() ?? "",
    minutes: formData.get("minutes")?.toString() ?? "",
    note: formData.get("note")?.toString(),
  }));
  announceTime(actor, entryId);
  revalidatePath("/app", "layout");
}

export async function applyEstimateAction(occurrenceId: string, taskTemplateId: string, formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(timePath(occurrenceId), () => applyExpectedDuration(actor, taskTemplateId, Number(formData.get("minutes"))));
  revalidatePath("/app", "layout");
}
