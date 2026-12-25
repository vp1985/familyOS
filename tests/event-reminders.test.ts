import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { db } from "../lib/db";
import { reminderBody, reminderTime, sendDueEventReminders } from "../lib/event-reminders";
import { fromWallTime } from "../lib/local-time";
import { savePushDevice, type PushMessage } from "../lib/push";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `termin-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const wall = (text: string) => new Date(`${text}:00.000Z`);
const people = { alex: "owner", bo: "admin", olga: "viewer", mika: "child", lina: "child", fremd: "owner" } as const;

/** Ein Lauf zur angegebenen Uhrzeit in der Familie; liefert „wer: Termin“. */
async function run(time: string, status?: number) {
  const got: string[] = [];
  const details: { message: PushMessage; ttl: number }[] = [];
  await sendDueEventReminders(fromWallTime(wall(time)), async (device, payload, ttl) => {
    if (status) throw Object.assign(new Error("x"), { statusCode: status });
    const message = JSON.parse(payload) as PushMessage;
    got.push(`${device.endpoint.split(`${prefix}-`)[1]}: ${message.title}`);
    details.push({ message, ttl });
  }, { userId: { startsWith: prefix } });
  return Object.assign(got.sort(), { details });
}

const addEvent = (title: string, startsAt: string, data: object = {}) => db.calendarEvent.create({
  data: { familyId: id("fam1"), title, startsAt: wall(startsAt), createdByUserId: id("alex"), createdAt: new Date("2026-01-01"), ...data },
});

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: ["mika", "lina"].map((name) => ({ id: id(`p-${name}`), familyId: id("fam1"), name, role: "child" as const })) });
  for (const [name, role] of Object.entries(people)) {
    await db.user.create({ data: {
      id: id(name), name, email: `${id(name)}@example.test`, passwordHash: "x",
      familyUsers: { create: { familyId: id(name === "fremd" ? "fam2" : "fam1"), role, familyMemberId: role === "child" ? id(`p-${name}`) : null } },
      sessions: { create: { id: id(`s-${name}`), tokenHash: id(name), expiresAt: new Date(Date.now() + 600_000) } },
    } });
    await savePushDevice(id(`s-${name}`), { endpoint: `https://fcm.googleapis.com/fcm/send/${id(name)}`, p256dh: "x", auth: "x" });
  }
});

beforeEach(async () => { if (!skip) await db.calendarEvent.deleteMany({ where: { familyId: id("fam1") } }); });

after(async () => {
  if (skip) return;
  await db.family.deleteMany({ where: { id: { in: [id("fam1"), id("fam2")] } } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("Zeitpunkt und Text", () => {
  assert.equal(reminderTime({ startsAt: wall("2026-05-10T15:00"), allDay: false }, 60).toISOString(), "2026-05-10T13:55:00.000Z");
  assert.equal(reminderTime({ startsAt: wall("2026-05-10T00:00"), allDay: true }, 60).toISOString(), "2026-05-09T18:00:00.000Z");
  assert.equal(reminderBody({ startsAt: wall("2026-05-10T15:00"), allDay: false, member: { name: "Mika" } }, wall("2026-05-10T14:00")), "Heute um 15:00 Uhr · Mika");
  assert.equal(reminderBody({ startsAt: wall("2026-05-11T00:30"), allDay: false, member: null }, wall("2026-05-10T23:30")), "Morgen um 00:30 Uhr · Familie");
  assert.equal(reminderBody({ startsAt: wall("2026-05-11T00:00"), allDay: true, member: null }, wall("2026-05-10T18:00")), "Morgen, ganztägig · Familie");
});

test("Eltern bei allem, Kinder bei Eigenem und Gemeinsamem, Betreuung und Fremde nie", { skip }, async () => {
  await addEvent("Zahnarzt", "2026-05-10T15:00", { familyMemberId: id("p-mika") });
  await addEvent("Kino", "2026-05-10T15:00");
  assert.deepEqual([...await run("2026-05-10T13:50")], [], "zu früh");
  const got = await run("2026-05-10T13:56");
  assert.deepEqual([...got], ["alex: Kino", "alex: Zahnarzt", "bo: Kino", "bo: Zahnarzt", "lina: Kino", "mika: Kino", "mika: Zahnarzt"]);
  assert.equal(got.details[0].ttl, 64 * 60, "verfällt mit dem Beginn");
  assert.deepEqual([...await run("2026-05-10T14:01")], [], "kein zweites Mal");
});

test("Verschoben erinnert neu, Vergangenes nicht", { skip }, async () => {
  const event = await addEvent("Training", "2026-05-10T15:00", { familyMemberId: id("p-lina") });
  assert.equal((await run("2026-05-10T14:00")).length, 3);
  await db.calendarEvent.update({ where: { id: event.id }, data: { startsAt: wall("2026-05-10T18:00") } });
  assert.equal((await run("2026-05-10T14:05")).length, 0);
  assert.equal((await run("2026-05-10T17:00")).length, 3);
  await addEvent("Vorbei", "2026-05-10T16:00");
  assert.equal((await run("2026-05-10T17:05")).length, 0);
});

test("Ganztägiges nur am Abend davor zwischen 18 und 22 Uhr, auch bei Sommerzeitwechsel", { skip }, async () => {
  await addEvent("Ausflug", "2026-03-29T00:00", { allDay: true });
  for (const time of ["2026-03-28T17:55", "2026-03-28T22:00", "2026-03-27T18:00", "2026-03-29T18:00"]) assert.equal((await run(time)).length, 0, time);
  assert.equal((await run("2026-03-28T18:00")).length, 4);
});

test("Eigener Vorlauf, abgewählt, kurz vorher selbst eingetragen", { skip }, async () => {
  await db.user.update({ where: { id: id("bo") }, data: { reminderMinutes: 15 } });
  await db.user.update({ where: { id: id("lina") }, data: { mutedPushKinds: ["events"] } });
  await addEvent("Essen", "2026-05-10T15:00");
  assert.deepEqual([...await run("2026-05-10T14:00")], ["alex: Essen", "mika: Essen"]);
  assert.deepEqual([...await run("2026-05-10T14:42")], ["bo: Essen"]);
  await addEvent("Spontan", "2026-05-11T15:00", { createdAt: fromWallTime(wall("2026-05-11T14:20")) });
  assert.deepEqual([...await run("2026-05-11T14:21")], ["mika: Spontan"]);
  assert.deepEqual([...await run("2026-05-11T14:45")], ["bo: Spontan"]);
});

test("Störung: neuer Versuch; gleichzeitige Läufe erinnern einmal", { skip }, async () => {
  await addEvent("Arzt", "2026-05-10T15:00", { familyMemberId: id("p-lina") });
  assert.equal((await run("2026-05-10T14:43", 503)).length, 0);
  const both = await Promise.all([run("2026-05-10T14:45"), run("2026-05-10T14:45")]);
  assert.deepEqual(both.flat().sort(), ["alex: Arzt", "bo: Arzt"]);
});
