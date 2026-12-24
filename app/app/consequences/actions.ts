"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveConsequence, updateConsequenceStatus } from "@/lib/consequences";

export async function createConsequenceAction(formData: FormData) {
  await saveConsequence(formData);
  revalidatePath("/app");
  revalidatePath("/app/consequences");
  redirect("/app/consequences");
}

export async function updateConsequenceStatusAction(consequenceId: string, status: string) {
  await updateConsequenceStatus(consequenceId, status);
  revalidatePath("/app");
  revalidatePath("/app/consequences");
}

export async function updateConsequenceAction(consequenceId: string, formData: FormData) {
  await saveConsequence(formData, consequenceId);
  revalidatePath("/app", "layout");
}
