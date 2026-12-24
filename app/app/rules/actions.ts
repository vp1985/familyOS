"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createRuleEvent, createRuleTemplates, deleteRuleEvent, saveRule, setRuleActive } from "@/lib/rules";

export async function createRuleAction(formData: FormData) {
  await saveRule(formData);
  revalidatePath("/app");
  revalidatePath("/app/rules");
  redirect("/app/rules");
}

export async function importRuleTemplatesAction(formData: FormData) {
  const createdCount = await createRuleTemplates(formData);
  revalidatePath("/app");
  revalidatePath("/app/rules");
  redirect(`/app/rules?imported=${createdCount}`);
}

export async function createRuleEventAction(ruleId: string, formData: FormData) {
  await createRuleEvent(ruleId, formData);
  revalidatePath("/app");
  revalidatePath("/app/rules");
  redirect("/app/rules");
}

export async function toggleRuleAction(ruleId: string, isActive: boolean) {
  await setRuleActive(ruleId, isActive);
  revalidatePath("/app/rules");
}

export async function updateRuleAction(ruleId: string, formData: FormData) {
  await saveRule(formData, ruleId);
  revalidatePath("/app", "layout");
}

export async function deleteRuleEventAction(eventId: string) {
  await deleteRuleEvent(eventId);
  revalidatePath("/app", "layout");
}
