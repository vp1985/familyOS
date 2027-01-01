"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteBirthday, saveBirthday } from "@/lib/birthdays";
import { createCalendarEvent, createCalendarSource, deleteCalendarEvent, deleteCalendarSource, deleteFollowingCalendarEvents, syncCalendarSourceById, updateCalendarEvent } from "@/lib/calendar";

function showDate(date: Date): never {
  revalidatePath("/app", "layout");
  redirect(`/app/calendar?date=${date.toISOString().slice(0, 10)}`);
}

export async function createCalendarEventAction(formData: FormData) {
  showDate(await createCalendarEvent(formData));
}

export async function updateCalendarEventAction(eventId: string, formData: FormData) {
  showDate(await updateCalendarEvent(eventId, formData));
}

export async function deleteCalendarEventAction(eventId: string) {
  await deleteCalendarEvent(eventId);
  revalidatePath("/app", "layout");
}

export async function deleteFollowingCalendarEventsAction(eventId: string) {
  await deleteFollowingCalendarEvents(eventId);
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

export async function saveBirthdayAction(birthdayId: string | null, formData: FormData) {
  await saveBirthday(birthdayId, formData);
  revalidatePath("/app", "layout");
  redirect("/app/calendar?saved=1");
}

export async function deleteBirthdayAction(birthdayId: string) {
  await deleteBirthday(birthdayId);
  revalidatePath("/app", "layout");
  redirect("/app/calendar");
}
