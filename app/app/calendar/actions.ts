"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createCalendarEvent, createCalendarSource, deleteCalendarEvent, deleteCalendarSource, syncCalendarSourceById, updateCalendarEvent } from "@/lib/calendar";

function showWeek(date: Date): never {
  revalidatePath("/app", "layout");
  redirect(`/app/calendar?week=${date.toISOString().slice(0, 10)}`);
}

export async function createCalendarEventAction(formData: FormData) {
  showWeek(await createCalendarEvent(formData));
}

export async function updateCalendarEventAction(eventId: string, formData: FormData) {
  showWeek(await updateCalendarEvent(eventId, formData));
}

export async function deleteCalendarEventAction(eventId: string) {
  await deleteCalendarEvent(eventId);
  revalidatePath("/app", "layout");
}

export async function createCalendarSourceAction(formData: FormData) {
  await createCalendarSource(formData);
  revalidatePath("/app", "layout");
  redirect("/app/calendar?saved=1");
}

export async function syncCalendarSourceAction(sourceId: string) {
  await syncCalendarSourceById(sourceId);
  revalidatePath("/app", "layout");
  redirect("/app/calendar?saved=1");
}

export async function deleteCalendarSourceAction(sourceId: string) {
  await deleteCalendarSource(sourceId);
  revalidatePath("/app", "layout");
  redirect("/app/calendar");
}
