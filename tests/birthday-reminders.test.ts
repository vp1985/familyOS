import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { sendDueBirthdayReminders } from "../lib/birthday-reminders";
import { db } from "../lib/db";
import { fromWallTime } from "../lib/local-time";
import { savePushDevice, type PushMessage } from "../lib/push";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `geburtstag-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const people = { alex: "owner", bo: "admin", olga: "viewer", mika: "child", fremd: "owner" } as const;

/** Ein Lauf zur angegebenen Uhrzeit in der Familie; liefert „wer: Titel“. */
async function run(time: string, status?: number) {
  const got: string[] = [];
  const details: { message: PushMessage; ttl: number }[] = [];
  await sendDueBirthdayReminders(fromWallTime(new Date(`${time}:00.000Z`)), async (device, payload, ttl) => {
    if (status) throw Object.assign(new Error("x"), { statusCode: status });
    const message = JSON.parse(payload) as PushMessage;
    got.push(`${device.endpoint.split(`${prefix}-`)[1]}: ${message.title}`);
    details.push({ message, ttl });
  }, { userId: { startsWith: prefix } });
  return { got: got.sort(), details };
}

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.create({ data: { id: id("p-mika"), familyId: id("fam1"), name: "Mika", role: "child", birthday: new Date("2018-03-12") } });
  for (const [name, role] of Object.entries(people)) {
    await db.user.create({ data: {
      id: id(name), name, email: `${id(name)}@example.test`, passwordHash: "x", mutedPushKinds: [],
      familyUsers: { create: { familyId: id(name === "fremd" ? "fam2" : "fam1"), role, familyMemberId: role === "child" ? id(`p-${name}`) : null } },
      sessions: { create: { id: id(`s-${name}`), tokenHash: id(name), expiresAt: new Date(Date.now() + 600_000) } },
    } });
    await savePushDevice(id(`s-${name}`), { endpoint: `https://fcm.googleapis.com/fcm/send/${id(name)}`, p256dh: "x", auth: "x" });
  }
  await db.relationshipContact.createMany({ data: [
    { id: id("oma"), familyId: id("fam1"), createdByUserId: id("alex"), name: "Oma", birthDay: 29, birthMonth: 3 },
    { id: id("onkel"), familyId: id("fam2"), createdByUserId: id("fremd"), name: "Onkel", birthDay: 12, birthMonth: 3 },
  ] });
});

beforeEach(async () => { if (!skip) await db.birthdayReminder.deleteMany({ where: { userId: { startsWith: prefix } } }); });

after(async () => {
  if (skip) return;
  await db.family.deleteMany({ where: { id: { in: [id("fam1"), id("fam2")] } } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("eine Woche vorher und am Tag selbst, nur die Eltern der Familie", { skip }, async () => {
  const everyone = ["alex: 🎂 Mika wird 9", "bo: 🎂 Mika wird 9", "fremd: 🎂 Onkel"];
  const week = await run("2027-03-05T08:00");
  assert.deepEqual(week.got, everyone);
  assert.equal(week.details[0].message.body, "In einer Woche, am Freitag, 12. März. Tippe für Geschenkideen.");
  assert.deepEqual(week.details.map(({ message }) => message.url).sort(), [id("onkel"), id("p-mika"), id("p-mika")].map((person) => `/app/relationships#person-${person}`), "zur Karte der Person");
  assert.deepEqual((await run("2027-03-05T08:05")).got, [], "kein zweites Mal");
  for (const day of ["06", "08", "11"]) assert.deepEqual((await run(`2027-03-${day}T12:00`)).got, [], day);
  const today = await run("2027-03-12T20:00");
  assert.deepEqual(today.got, everyone);
  assert.equal(today.details[0].message.body, "Heute ist Geburtstag.");
  assert.equal(today.details[0].message.url, "/app/calendar?view=day&date=2027-03-12");
  assert.equal(today.details[0].ttl, 4 * 3600, "verfällt um Mitternacht");
  assert.deepEqual((await run("2028-03-12T08:00")).got.slice(0, 2), ["alex: 🎂 Mika wird 10", "bo: 🎂 Mika wird 10"], "im nächsten Jahr wieder");
});

test("an den eigenen Geburtstag wird niemand erinnert", { skip }, async () => {
  await db.familyMember.create({ data: { id: id("p-alex"), familyId: id("fam1"), name: "Alex", role: "parent", birthday: new Date("1985-07-20"), userAccounts: { connect: { familyId_userId: { familyId: id("fam1"), userId: id("alex") } } } } });
  for (const time of ["2027-07-13T08:00", "2027-07-20T08:00"]) assert.deepEqual((await run(time)).got, ["bo: 🎂 Alex wird 42"], time);
});

test("ohne eigenes Einschalten kommt keine Erinnerung", { skip }, async () => {
  const neu = await db.user.create({ data: { id: id("neu"), name: "Neu", email: `${id("neu")}@example.test`, passwordHash: "x" } });
  assert.deepEqual(neu.mutedPushKinds, ["birthdays"]);
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: neu.mutedPushKinds } });
  assert.deepEqual((await run("2027-03-29T08:00")).got, ["alex: 🎂 Oma"]);
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: [] } });
});

test("nur zwischen 8 und 22 Uhr, auch über die Sommerzeit hinweg", { skip }, async () => {
  for (const time of ["2027-03-22T07:55", "2027-03-22T22:00", "2027-03-29T00:30"]) assert.deepEqual((await run(time)).got, [], time);
  assert.deepEqual((await run("2027-03-22T08:00")).got, ["alex: 🎂 Oma", "bo: 🎂 Oma"]);
  assert.deepEqual((await run("2027-03-29T08:00")).got, ["alex: 🎂 Oma", "bo: 🎂 Oma"]);
});

test("abgewählt, Störung und gleichzeitige Läufe", { skip }, async () => {
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: ["birthdays"] } });
  assert.deepEqual((await run("2027-03-29T08:00", 503)).got, []);
  const both = await Promise.all([run("2027-03-29T08:05"), run("2027-03-29T08:05")]);
  assert.deepEqual(both.flatMap(({ got }) => got), ["alex: 🎂 Oma"]);
});
