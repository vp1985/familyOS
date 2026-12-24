"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createRelationshipContact,
  createRelationshipGiftIdea,
  createRelationshipGiftList,
  createRelationshipPreference,
  deleteRelationshipContact,
  deleteRelationshipGiftIdea,
  deleteRelationshipPreference,
  updateRelationshipGiftIdeaStatus,
} from "@/lib/relationships";

export async function createRelationshipContactAction(formData: FormData) {
  await createRelationshipContact(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function createRelationshipPreferenceAction(formData: FormData) {
  await createRelationshipPreference(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function createRelationshipGiftListAction(formData: FormData) {
  await createRelationshipGiftList(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function createRelationshipGiftIdeaAction(formData: FormData) {
  await createRelationshipGiftIdea(formData);
  revalidatePath("/app/relationships");
  redirect("/app/relationships");
}

export async function deleteRelationshipContactAction(id: string) {
  await deleteRelationshipContact(id);
  revalidatePath("/app/relationships");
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
