import type { Prisma } from "@prisma/client";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { z } from "zod";
import { db } from "@/lib/db";

/** Versand an die Push-Dienste der Browser. Inhalte sind bis zum Gerät verschlüsselt. */

export const pushKinds = ["events", "birthdays", "work", "tasks", "unlocks"] as const;
export type PushKind = (typeof pushKinds)[number];
export type PushMessage = { title: string; body: string; url: string; tag: string };
export type PushSender = (device: { endpoint: string; p256dh: string; auth: string }, payload: string, ttlSeconds: number) => Promise<unknown>;

const DAY_SECONDS = 24 * 60 * 60;
const pushHosts = ["fcm.googleapis.com", "web.push.apple.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];

/** Die Adresse kommt vom Gerät. Nur bekannte Push-Dienste, sonst ließen sich darüber interne Dienste ansprechen. */
export function isPushEndpoint(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.port && !url.username && !url.password
    && pushHosts.some((host) => (host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host));
}

const base64Bytes = (length: number) => z.string().regex(/^[\w-]+=*$/).refine((value) => Buffer.from(value, "base64url").length === length);
const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({ p256dh: base64Bytes(65), auth: base64Bytes(16) }),
});

export function parsePushSubscription(input: unknown) {
  const parsed = subscriptionSchema.safeParse(input);
  return parsed.success ? { endpoint: parsed.data.endpoint, ...parsed.data.keys } : null;
}

/** Wer diese Art nicht abgewählt hat und ein angemeldetes Gerät mit Mitteilungen besitzt. */
export function reachableUser(kind: PushKind): Prisma.UserWhereInput {
  return { NOT: { mutedPushKinds: { has: kind } }, sessions: { some: { expiresAt: { gt: new Date() }, pushDevice: { isNot: null } } } };
}

export async function getPushKey() {
  const stored = await db.pushKey.findUnique({ where: { id: 1 } });
  if (stored) return stored;
  // Bei gleichzeitigen Aufrufen gewinnt der erste, alle lesen danach denselben Schlüssel.
  await db.pushKey.createMany({ data: [{ id: 1, ...generateVAPIDKeys() }], skipDuplicates: true });
  return db.pushKey.findUniqueOrThrow({ where: { id: 1 } });
}

/** Eine Anmeldung hat höchstens ein Gerät, ein Gerät gehört immer der zuletzt angemeldeten Person. */
export async function savePushDevice(sessionId: string, device: { endpoint: string; p256dh: string; auth: string }) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${device.endpoint}))`;
    await tx.pushDevice.deleteMany({ where: { OR: [{ endpoint: device.endpoint }, { sessionId }] } });
    await tx.pushDevice.create({ data: { sessionId, ...device } });
  });
}

const sendWithWebPush: PushSender = async (device, payload, ttlSeconds) => {
  const { publicKey, privateKey } = await getPushKey();
  await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
    // Apple und Google verlangen eine Kontaktangabe. Ohne eigene Angabe steht hier bewusst nichts Persönliches.
    vapidDetails: { subject: process.env.FAMILYOS_PUSH_CONTACT || "mailto:admin@example.com", publicKey, privateKey },
    TTL: ttlSeconds,
    urgency: "high",
    timeout: 10_000,
  });
};

/** Schickt an alle passenden Geräte. Wirft nie: Eine ausgefallene Benachrichtigung darf nichts anderes stören. */
export async function sendPush(where: Prisma.PushDeviceWhereInput, message: PushMessage, send: PushSender = sendWithWebPush, ttlSeconds = DAY_SECONDS) {
  const devices = await db.pushDevice.findMany({ where: { AND: [where, { session: { expiresAt: { gt: new Date() } } }] } });
  const results = await Promise.all(devices.map(async (device) => {
    try {
      await send(device, JSON.stringify(message), ttlSeconds);
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // 404 und 410: Das Gerät hat Benachrichtigungen abgeschaltet oder den Browser entfernt.
      if (status === 404 || status === 410) await db.pushDevice.deleteMany({ where: { id: device.id } });
      else console.error("Benachrichtigung nicht zugestellt:", new URL(device.endpoint).hostname, status ?? (error as Error).message);
      return false;
    }
  }));
  return { sent: results.filter(Boolean).length, failed: results.filter((ok) => !ok).length };
}
