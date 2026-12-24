"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createMealPlanEntry, deleteMealPlanEntry } from "@/lib/meal-planner";

export async function createMealPlanEntryAction(formData: FormData) {
  await createMealPlanEntry(formData);
  revalidatePath("/app", "layout");
  redirect(`/app/meals?week=${formData.get("plannedDate")}`);
}

export async function deleteMealPlanEntryAction(entryId: string) {
  await deleteMealPlanEntry(entryId);
  revalidatePath("/app", "layout");
}
