"use server";

import { revalidatePath } from "next/cache";
import { requireFamilyActor } from "@/lib/family-context";
import { runOrRedirect } from "@/lib/task-time-errors";
import { correctTaskTime, reviewTaskTime } from "@/lib/task-time-store";
import { decidePayout, requestPayout, type PayoutDecision } from "@/lib/work-account";

const PATH = "/app/work-account";

export async function reviewTimeAction(path: string, entryId: string, decision: "APPROVED" | null, formData: FormData) {
  const actor = await requireFamilyActor();
  const chosen = decision ?? (formData.get("decision")?.toString() === "REJECTED" ? "REJECTED" : "RETURNED");
  await runOrRedirect(path, () => reviewTaskTime(actor, entryId, chosen, formData.get("reason")?.toString()));
  revalidatePath("/app", "layout");
}

export async function correctTimeAction(path: string, entryId: string, formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(path, () => correctTaskTime(actor, entryId, { minutes: formData.get("minutes")?.toString() ?? "", reason: formData.get("reason")?.toString() ?? "" }));
  revalidatePath("/app", "layout");
}

export async function requestPayoutAction(formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(PATH, () => requestPayout(actor, {
    childId: formData.get("childId")?.toString(),
    amount: formData.get("amount")?.toString(),
    method: formData.get("method")?.toString(),
    note: formData.get("note")?.toString(),
  }));
  revalidatePath("/app", "layout");
}

export async function decidePayoutAction(requestId: string, decision: PayoutDecision, formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect(PATH, () => decidePayout(actor, requestId, decision, formData.get("reason")?.toString()));
  revalidatePath("/app", "layout");
}
