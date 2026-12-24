"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireFamilyActor } from "@/lib/family-context";
import { runOrRedirect } from "@/lib/task-time-errors";
import { TaskTimeError } from "@/lib/task-time-store";
import { importTimeMarkSessions } from "@/lib/timemark-import";

const itemsSchema = z.array(z.object({ taskOccurrenceId: z.string().min(1), session: z.unknown() }));

function parseItems(value: string | undefined) {
  try {
    return itemsSchema.parse(JSON.parse(value ?? ""));
  } catch {
    throw new TaskTimeError("timemark-invalid");
  }
}

export async function importTimeMarkAction(formData: FormData) {
  const actor = await requireFamilyActor();
  await runOrRedirect("/app/work-account/timemark", () => importTimeMarkSessions(actor, parseItems(formData.get("items")?.toString())));
  revalidatePath("/app", "layout");
  redirect("/app/work-account?saved=timemark");
}
