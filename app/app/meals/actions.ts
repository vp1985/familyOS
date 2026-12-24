"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteMealPlanEntry, saveMealPlanEntry } from "@/lib/meal-planner";

export async function createMealPlanEntryAction(formData: FormData) {
  await saveMealPlanEntry(formData);
  revalidatePath("/app", "layout");
  redirect(`/app/meals?week=${formData.get("plannedDate")}`);
}

export async function deleteMealPlanEntryAction(entryId: string) {
  await deleteMealPlanEntry(entryId);
  revalidatePath("/app", "layout");
}

export async function updateMealPlanEntryAction(entryId: string, formData: FormData) {
  await saveMealPlanEntry(formData, entryId);
  revalidatePath("/app", "layout");
}
