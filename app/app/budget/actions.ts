"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deactivateHouseholdBudgetPlanItem, deleteHouseholdBudgetEntry, saveHouseholdBudgetEntry, saveHouseholdBudgetPlanItem } from "@/lib/household-budget";

export async function createHouseholdBudgetPlanItemAction(formData: FormData) {
  await saveHouseholdBudgetPlanItem(formData);
  revalidatePath("/app/budget");
  redirect("/app/budget");
}

export async function createHouseholdBudgetEntryAction(formData: FormData) {
  const month = await saveHouseholdBudgetEntry(formData);
  revalidatePath("/app/budget");
  redirect(`/app/budget?month=${month}`);
}

export async function deactivateHouseholdBudgetPlanItemAction(formData: FormData) {
  const itemId = formData.get("itemId")?.toString();
  if (!itemId) redirect("/app/budget?error=invalid-plan-item");
  await deactivateHouseholdBudgetPlanItem(itemId);
  revalidatePath("/app/budget");
  redirect("/app/budget");
}

export async function deleteHouseholdBudgetEntryAction(entryId: string) {
  await deleteHouseholdBudgetEntry(entryId);
  revalidatePath("/app/budget");
}

export async function updateHouseholdBudgetEntryAction(entryId: string, formData: FormData) {
  await saveHouseholdBudgetEntry(formData, entryId);
  revalidatePath("/app/budget");
}

export async function updateHouseholdBudgetPlanItemAction(itemId: string, formData: FormData) {
  await saveHouseholdBudgetPlanItem(formData, itemId);
  revalidatePath("/app/budget");
}
