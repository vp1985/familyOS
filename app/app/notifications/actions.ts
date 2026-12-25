"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSessionId } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireFamilyRole } from "@/lib/family-context";
import { reminderOptions } from "@/lib/event-reminders";
import { getPushKey, parsePushSubscription, pushKinds, savePushDevice, sendPush } from "@/lib/push";

/** Betreuung bekommt keine Benachrichtigungen, weil niemand auf sie wartet. */
async function requireDevice() {
  const context = await requireFamilyRole(["owner", "admin", "child"]);
  return { context, sessionId: await getCurrentSessionId(context.user.id) };
}

export async function getPushPublicKeyAction() {
  await requireDevice();
  return (await getPushKey()).publicKey;
}

export async function savePushDeviceAction(subscription: unknown) {
  const { sessionId } = await requireDevice();
  const device = parsePushSubscription(subscription);
  if (!sessionId || !device) return false;
  await savePushDevice(sessionId, device);
  return true;
}

export async function removePushDeviceAction() {
  const { sessionId } = await requireDevice();
  if (sessionId) await db.pushDevice.deleteMany({ where: { sessionId } });
}

export async function testPushAction() {
  const { sessionId } = await requireDevice();
  if (!sessionId) return false;
  const { sent } = await sendPush({ sessionId }, { title: "FamilyOS", body: "Benachrichtigungen funktionieren auf diesem Gerät.", url: "/app/notifications", tag: "test" });
  return sent > 0;
}

export async function savePushKindsAction(formData: FormData) {
  const { context } = await requireDevice();
  const wanted = formData.getAll("kind").map(String);
  const reminder = reminderOptions.find((option) => String(option.minutes) === formData.get("reminderMinutes")?.toString());
  await db.user.update({
    where: { id: context.user.id },
    data: { mutedPushKinds: pushKinds.filter((kind) => !wanted.includes(kind)), ...(reminder ? { reminderMinutes: reminder.minutes } : {}) },
  });
  revalidatePath("/app/notifications");
}
