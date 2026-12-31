"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteBoardDevice, releaseBoardDevice } from "@/lib/board";
import { connectTrainings, disconnectTrainings, saveTrainingPeople } from "@/lib/trainings";
import { connectUnlockBridge, disconnectUnlockBridge } from "@/lib/unlocks";

export async function releaseBoardDeviceAction(formData: FormData) {
  await releaseBoardDevice(formData);
  redirect("/tafel");
}

export async function deleteBoardDeviceAction(deviceId: string) {
  await deleteBoardDevice(deviceId);
  revalidatePath("/app/settings");
}

/** Liefert die Zugangsdaten nur dieses eine Mal. Gespeichert ist nur der Hash des Schlüssels. */
export async function connectUnlockBridgeAction() {
  const access = await connectUnlockBridge();
  revalidatePath("/app/settings");
  return access;
}

export async function disconnectUnlockBridgeAction() {
  await disconnectUnlockBridge();
  revalidatePath("/app/settings");
}

export async function connectTrainingsAction(formData: FormData) {
  await connectTrainings(formData);
  revalidatePath("/app", "layout");
}

export async function saveTrainingPeopleAction(formData: FormData) {
  await saveTrainingPeople(formData);
  revalidatePath("/app", "layout");
  redirect("/app/settings?saved=1");
}

export async function disconnectTrainingsAction() {
  await disconnectTrainings();
  revalidatePath("/app", "layout");
}
