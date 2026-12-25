"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteBoardDevice, releaseBoardDevice } from "@/lib/board";

export async function releaseBoardDeviceAction(formData: FormData) {
  await releaseBoardDevice(formData);
  redirect("/tafel");
}

export async function deleteBoardDeviceAction(deviceId: string) {
  await deleteBoardDevice(deviceId);
  revalidatePath("/app/settings");
}
