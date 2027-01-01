"use server";

import { revalidatePath } from "next/cache";
import { saveTimetable } from "@/lib/timetable";

export async function saveTimetableAction(memberId: string, formData: FormData) {
  await saveTimetable(memberId, formData);
  revalidatePath("/app", "layout");
}
