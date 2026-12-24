"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addMealIngredients, addShoppingItems, deleteShoppingItem, finishShopping, setShoppingItemChecked, updateShoppingItem } from "@/lib/shopping";

export async function addShoppingItemsAction(formData: FormData) {
  await addShoppingItems(formData);
  revalidatePath("/app/shopping");
}

export async function setShoppingItemCheckedAction(itemId: string, checked: boolean) {
  await setShoppingItemChecked(itemId, checked);
  revalidatePath("/app/shopping");
}

export async function updateShoppingItemAction(itemId: string, formData: FormData) {
  await updateShoppingItem(itemId, formData);
  revalidatePath("/app/shopping");
}

export async function deleteShoppingItemAction(itemId: string) {
  await deleteShoppingItem(itemId);
  revalidatePath("/app/shopping");
}

export async function addMealIngredientsAction(mealPlanEntryId: string) {
  await addMealIngredients(mealPlanEntryId);
  revalidatePath("/app", "layout");
}

export async function finishShoppingAction(formData: FormData) {
  await finishShopping(formData);
  revalidatePath("/app", "layout");
  redirect("/app/shopping?saved=1");
}
