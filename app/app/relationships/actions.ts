"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createRelationshipPreference,
  deleteRelationshipContact,
  deleteRelationshipGiftIdea,
  deleteRelationshipGiftList,
  deleteRelationshipPreference,
  mergeRelationshipContact,
  saveRelationshipContact,
  saveRelationshipGiftIdea,
  saveRelationshipGiftList,
  updateRelationshipGiftIdeaStatus,
} from "@/lib/relationships";

export async function createRelationshipContactAction(formData: FormData) {
  await saveRelationshipContact(formData);
  revalidatePath("/app", "layout");
  redirect("/app/relationships");
}

export async function createRelationshipPreferenceAction(formData: FormData) {
  await createRelationshipPreference(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function createRelationshipGiftListAction(formData: FormData) {
  await saveRelationshipGiftList(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function createRelationshipGiftIdeaAction(formData: FormData) {
  await saveRelationshipGiftIdea(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function deleteRelationshipContactAction(id: string) {
  await deleteRelationshipContact(id);
  revalidatePath("/app", "layout");
}

export async function mergeRelationshipContactAction(id: string) {
  await mergeRelationshipContact(id);
  revalidatePath("/app", "layout");
}

export async function deleteRelationshipPreferenceAction(id: string) {
  await deleteRelationshipPreference(id);
  revalidatePath("/app/relationships");
}

export async function deleteRelationshipGiftIdeaAction(id: string) {
  await deleteRelationshipGiftIdea(id);
  revalidatePath("/app/relationships");
}

export async function updateRelationshipGiftIdeaStatusAction(ideaId: string, formData: FormData) {
  await updateRelationshipGiftIdeaStatus(ideaId, formData.get("status")?.toString() ?? "");
  revalidatePath("/app/relationships");
}

export async function updateRelationshipContactAction(id: string, formData: FormData) {
  await saveRelationshipContact(formData, id);
  revalidatePath("/app", "layout");
}

export async function updateRelationshipGiftListAction(id: string, formData: FormData) {
  await saveRelationshipGiftList(formData, id);
  revalidatePath("/app/relationships");
}

export async function updateRelationshipGiftIdeaAction(id: string, formData: FormData) {
  await saveRelationshipGiftIdea(formData, id);
  revalidatePath("/app/relationships");
}

export async function deleteRelationshipGiftListAction(id: string) {
  await deleteRelationshipGiftList(id);
  revalidatePath("/app/relationships");
}
