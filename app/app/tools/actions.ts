"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFamilyAdmin } from "@/lib/family-context";
import { saveToPerson } from "@/lib/people";

export async function addChessGuestAction(formData: FormData) {
  const context = await requireFamilyAdmin();
  await saveToPerson(context, formData, { playsChess: true }, "/app/tools");
  revalidatePath("/app", "layout");
  redirect("/app/tools#chess-clock-title");
}
