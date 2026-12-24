"use server";

import { revalidatePath } from "next/cache";
import { requireFamilyActor } from "@/lib/family-context";
import { deleteReferenceRun, saveReferenceRun, startReferenceRun } from "@/lib/task-reference-runs";
import { runOrRedirect } from "@/lib/task-time-errors";

const PATH = "/app/tasks/reference-run";

export async function startReferenceRunAction(formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(PATH, () => startReferenceRun(actor, formData.get("title")?.toString() ?? ""));
  revalidatePath(PATH);
}

export async function saveReferenceRunAction(runId: string, formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(PATH, () => saveReferenceRun(actor, runId, {
    note: formData.get("note")?.toString(),
    steps: (formData.get("steps")?.toString() ?? "").split("\n"),
    stop: formData.get("intent")?.toString() === "stop",
  }));
  revalidatePath(PATH);
}

export async function deleteReferenceRunAction(runId: string) {
  const actor = await requireFamilyActor();
  await runOrRedirect(PATH, () => deleteReferenceRun(actor, runId));
  revalidatePath(PATH);
}
