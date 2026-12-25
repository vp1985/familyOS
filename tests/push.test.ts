import assert from "node:assert/strict";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { getPushKey, isPushEndpoint, parsePushSubscription, savePushDevice, sendPush, type PushMessage, type PushSender } from "../lib/push";
import { notifyPayout, notifyTask, notifyTime } from "../lib/push-events";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `push-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const endpoint = (name: string) => `https://fcm.googleapis.com/fcm/send/${id(name)}`;
const message: PushMessage = { title: "T", body: "B", url: "/app", tag: "t" };
const people = { alex: "owner", bo: "admin", olga: "viewer", mika: "child", lina: "child", fremd: "owner" } as const;
type Person = keyof typeof people;
const actor = (name: Person) => ({ familyId: id(name === "fremd" ? "fam2" : "fam1"), userId: id(name), role: people[name] });

/** Führt ein Ereignis aus und liefert, wer welche Nachricht bekam. */
async function received(event: (send: PushSender) => Promise<unknown>) {
  const got: Record<string, PushMessage> = {};
  await event(async (device, payload) => { got[device.endpoint.split(`${prefix}-`)[1]] = JSON.parse(payload); });
  return got;
}

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: ["mika", "lina"].map((name) => ({ id: id(`p-${name}`), familyId: id("fam1"), name, role: "child" as const })) });
  for (const [name, role] of Object.entries(people)) {
    await db.user.create({ data: {
      id: id(name), name, email: `${id(name)}@example.test`, passwordHash: "x",
      familyUsers: { create: { familyId: actor(name as Person).familyId, role, familyMemberId: role === "child" ? id(`p-${name}`) : null } },
      sessions: { create: { id: id(`s-${name}`), tokenHash: id(name), expiresAt: new Date(Date.now() + 60_000) } },
    } });
    await savePushDevice(id(`s-${name}`), { endpoint: endpoint(name), p256dh: "x", auth: "x" });
  }
  await db.taskTemplate.create({ data: { id: id("tpl"), familyId: id("fam1"), title: "Rasen", category: "test", createdByUserId: id("alex") } });
  await db.taskOccurrence.createMany({ data: ["t1", "t2"].map((name) => ({ id: id(name), familyId: id("fam1"), taskTemplateId: id("tpl"), familyMemberId: id("p-mika"), titleSnapshot: "Rasen", status: "done" as const })) });
  await db.taskTimeEntry.create({ data: { id: id("time"), familyId: id("fam1"), taskOccurrenceId: id("t1"), childId: id("p-mika"), source: "MANUAL", startedAt: new Date(), endedAt: new Date(), status: "COMPLETED", reviewStatus: "PENDING", createdByUserId: id("mika") } });
  await db.workPayoutRequest.create({ data: { id: id("pay"), familyId: id("fam1"), childId: id("p-mika"), requestedByUserId: id("mika"), amountCents: 1234, method: "TRANSFER" } });
});

after(async () => {
  if (skip) return;
  await db.workPayoutRequest.deleteMany({ where: { familyId: id("fam1") } });
  await db.taskTimeEntry.deleteMany({ where: { familyId: id("fam1") } });
  await db.family.deleteMany({ where: { id: { in: [id("fam1"), id("fam2")] } } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("nur Adressen bekannter Push-Dienste", () => {
  for (const good of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-am3p.notify.windows.com/w/?token=x"]) assert.ok(isPushEndpoint(good), good);
  for (const bad of ["http://fcm.googleapis.com/x", "https://192.168.1.1/x", "https://localhost/x", "https://fcm.googleapis.com.example.test/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://evilnotify.windows.com/x", "x"]) assert.ok(!isPushEndpoint(bad), bad);
});

test("Anmeldung eines Geräts wird geprüft", () => {
  const curve = createECDH("prime256v1");
  const keys = { p256dh: curve.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
  assert.deepEqual(parsePushSubscription({ endpoint: endpoint("x"), expirationTime: null, keys }), { endpoint: endpoint("x"), ...keys });
  for (const bad of [null, {}, { endpoint: "https://example.test", keys }, { endpoint: endpoint("x"), keys: { ...keys, auth: "kurz" } }, { endpoint: endpoint("x"), keys: { ...keys, p256dh: "A".repeat(20) } }]) assert.equal(parsePushSubscription(bad), null);
});

test("Zeit und Auszahlung: Kind wartet auf Eltern, Antwort geht nur an dieses Kind", { skip }, async () => {
  const time = await received((send) => notifyTime(actor("mika"), id("time"), send));
  assert.deepEqual(Object.keys(time).sort(), ["alex", "bo"]);
  assert.equal(time.alex.body, "mika: Rasen");
  assert.deepEqual(await received((send) => notifyTime(actor("alex"), id("time"), send)), {}, "ohne Entscheidung keine Antwort");
  await db.taskTimeEntry.update({ where: { id: id("time") }, data: { reviewStatus: "APPROVED" } });
  assert.deepEqual(Object.keys(await received((send) => notifyTime(actor("alex"), id("time"), send))), ["mika"]);
  assert.deepEqual(await received((send) => notifyTime(actor("fremd"), id("time"), send)), {}, "fremde Familie");

  const asked = await received((send) => notifyPayout(actor("mika"), id("pay"), send));
  assert.deepEqual(Object.keys(asked).sort(), ["alex", "bo"]);
  assert.doesNotMatch(JSON.stringify(asked), /12[.,]?34/, "kein Betrag auf dem Sperrbildschirm");
  await db.workPayoutRequest.update({ where: { id: id("pay") }, data: { status: "PAID" } });
  assert.equal((await received((send) => notifyPayout(actor("bo"), id("pay"), send))).mika.title, "Auszahlung erledigt");
});

test("Aufgaben: gebündelt an Eltern, Bestätigung ans Kind, abgewählte Arten bleiben still", { skip }, async () => {
  const done = await received((send) => notifyTask(actor("olga"), id("t1"), send));
  assert.deepEqual(Object.keys(done).sort(), ["alex", "bo"]);
  assert.equal(done.alex.title, "2 Aufgaben warten auf Bestätigung");
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: ["tasks"] } });
  assert.deepEqual(Object.keys(await received((send) => notifyTask(actor("mika"), id("t1"), send))), ["alex"]);
  await db.taskOccurrence.update({ where: { id: id("t1") }, data: { status: "confirmed" } });
  assert.deepEqual(Object.keys(await received((send) => notifyTask(actor("alex"), id("t1"), send))), ["mika"]);
});

test("Geräte: abgelaufen, gesperrt, abgemeldet, weitergegeben", { skip }, async () => {
  const mine = { session: { userId: { startsWith: prefix } } };
  const reach = async () => Object.keys(await received((send) => sendPush(mine, message, send))).sort();
  assert.equal((await reach()).length, 6);
  await db.session.update({ where: { id: id("s-lina") }, data: { expiresAt: new Date(0) } });
  assert.ok(!(await reach()).includes("lina"));
  await db.familyUser.updateMany({ where: { userId: id("bo") }, data: { childAccountEnabled: false } });
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: [] } });
  assert.deepEqual(Object.keys(await received((send) => notifyTask(actor("mika"), id("t2"), send))), ["alex"]);
  await savePushDevice(id("s-olga"), { endpoint: endpoint("alex"), p256dh: "x", auth: "x" });
  assert.equal(await db.pushDevice.count({ where: { sessionId: id("s-alex") } }), 0, "Gerät gehört der neuen Anmeldung");
  await db.session.delete({ where: { id: id("s-olga") } });
  assert.equal(await db.pushDevice.count({ where: { endpoint: endpoint("alex") } }), 0);
});

test("Fehler: verschwundene Geräte werden entfernt, Störungen nicht", { skip }, async () => {
  const mika = { sessionId: id("s-mika") };
  const fail = (statusCode: number): PushSender => () => Promise.reject(Object.assign(new Error("x"), { statusCode }));
  assert.deepEqual(await sendPush(mika, message, fail(503)), { sent: 0, failed: 1 });
  assert.equal(await db.pushDevice.count({ where: mika }), 1);
  await sendPush(mika, message, fail(410));
  assert.equal(await db.pushDevice.count({ where: mika }), 0);
});

test("Schlüssel entsteht einmal, auch bei gleichzeitigem Start", { skip }, async () => {
  const keys = await Promise.all(Array.from({ length: 5 }, () => getPushKey()));
  assert.equal(new Set(keys.map((key) => key.publicKey)).size, 1);
});
