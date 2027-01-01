"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addStarterRecipes, deleteDish, rateDish, rememberMeal, saveDish, saveKitchenDevices } from "@/lib/dishes";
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

export async function createDishAction(formData: FormData) {
  await saveDish(formData);
  revalidatePath("/app/meals", "layout");
}

export async function updateDishAction(dishId: string, formData: FormData) {
  await saveDish(formData, dishId);
  revalidatePath("/app/meals", "layout");
}

export async function deleteDishAction(dishId: string) {
  await deleteDish(dishId);
  revalidatePath("/app/meals", "layout");
  redirect("/app/meals/recipes");
}

export async function rememberMealAction(mealPlanEntryId: string) {
  await rememberMeal(mealPlanEntryId);
  revalidatePath("/app/meals", "layout");
}

export async function addStarterRecipesAction(formData: FormData) {
  await addStarterRecipes(formData);
  revalidatePath("/app/meals", "layout");
}

export async function rateDishAction(dishId: string, familyMemberId: string, formData: FormData) {
  await rateDish(dishId, familyMemberId, formData);
  revalidatePath("/app/meals", "layout");
}

export async function importDishAction(formData: FormData) {
  const dishId = await saveDish(formData);
  revalidatePath("/app/meals", "layout");
  redirect(`/app/meals/recipes/${dishId}`);
}

export async function saveKitchenDevicesAction(formData: FormData) {
  await saveKitchenDevices(formData);
  revalidatePath("/app/meals", "layout");
}
