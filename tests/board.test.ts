import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { hashSessionToken } from "../lib/auth-utils";
import { checkOnBoard, findBoardDevice, getBoardData, parseBoardCheck, type BoardAccess } from "../lib/board";
import { db } from "../lib/db";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `board-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const access = (family: string): BoardAccess => ({ familyId: id(family), userId: id(`alex-${family}`), isDevice: true });
// Freitag, 14:00 Uhr in Berlin
const now = new Date("2026-05-15T12:00:00.000Z");
const wall = (value: string) => new Date(`2026-05-${value}:00.000Z`);
const statusOf = async (name: string) => (await db.taskOccurrence.findUniqueOrThrow({ where: { id: id(name) } })).status;

before(async () => {
  if (skip) return;
  for (const family of ["fam1", "fam2"]) {
    await db.user.create({ data: { id: id(`alex-${family}`), name: "Alex", email: `${id(family)}@example.test`, passwordHash: "x" } });
    await db.family.create({ data: { id: id(family), name: family, users: { create: { userId: id(`alex-${family}`), role: "owner" } } } });
    await db.familyMember.create({ data: { id: id(`mika-${family}`), familyId: id(family), name: `Mika ${family}`, role: "child" } });
    await db.taskTemplate.create({ data: { id: id(`tpl-${family}`), familyId: id(family), title: "x", category: "x", createdByUserId: id(`alex-${family}`) } });
  }
  await db.familyMember.create({ data: { id: id("alt"), familyId: id("fam1"), name: "Archiviert", role: "child", archivedAt: now } });
  await db.calendarEvent.create({ data: {
    id: id("plan-termin"), familyId: id("fam1"), title: "Geburtstag", startsAt: wall("20T00:00"), createdByUserId: id("alex-fam1"),
    planningEvent: { create: { id: id("plan"), familyId: id("fam1"), type: "BIRTHDAY", createdByUserId: id("alex-fam1") } },
  } });
  const task = (name: string, extra: object = {}, family = "fam1") => db.taskOccurrence.create({ data: { id: id(name), familyId: id(family), taskTemplateId: id(`tpl-${family}`), familyMemberId: id(`mika-${family}`), titleSnapshot: name, dueAt: wall("15T00:00"), ...extra } });
  await task("heute", { moneyRewardCents: 500, drachmenReward: 7 });
  await task("geld-ohne-pruefung", { moneyRewardCents: 500, requiresConfirmation: false });
  await task("punkte-ohne-pruefung", { drachmenReward: 7, requiresConfirmation: false, dueAt: wall("15T18:30") });
  await task("gestern", { dueAt: wall("14T00:00") });
  await task("morgen", { dueAt: wall("16T00:00") });
  await task("ueberraschung", { planningEventId: id("plan") });
  await task("archiviert", { familyMemberId: id("alt") });
  await task("schon-erledigt", { status: "done", doneAt: new Date("2026-05-14T22:30:00.000Z") });
  await task("gestern-erledigt", { status: "done", doneAt: new Date("2026-05-14T21:30:00.000Z") });
  await task("fremd", {}, "fam2");
  const event = (title: string, startsAt: Date, extra: object = {}) => db.calendarEvent.create({ data: { familyId: id("fam1"), title, startsAt, createdByUserId: id("alex-fam1"), description: "geheime Notiz", ...extra } });
  await event("Zahnarzt", wall("15T15:00"), { familyMemberId: id("mika-fam1") });
  await event("Grillen", wall("15T19:00"));
  await event("Schwimmen", wall("16T10:00"), { familyMemberId: id("mika-fam1") });
  for (const family of ["fam1", "fam2"]) await db.shoppingItem.create({ data: { id: id(`milch-${family}`), familyId: id(family), name: "Milch", createdByUserId: id(`alex-${family}`) } });
  await db.boardDevice.create({ data: { familyId: id("fam1"), name: "Küche", tokenHash: hashSessionToken(id("token")), createdByUserId: id("alex-fam1"), lastSeenAt: new Date(0) } });
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  }
  await db.$disconnect();
});

test("die Tafel zeigt den heutigen Tag je Person, ohne Archivierte und Planungen", { skip }, async () => {
  const data = await getBoardData(id("fam1"), now);
  assert.deepEqual(data.members.map((member) => member.name), ["Mika fam1"]);
  const [mika] = data.members;
  assert.deepEqual(mika.tasks.map((task) => task.title).sort(), ["geld-ohne-pruefung", "gestern", "heute", "punkte-ohne-pruefung"]);
  assert.deepEqual(mika.tasks.filter((task) => task.overdue).map((task) => task.title), ["gestern"]);
  assert.equal(mika.tasks.find((task) => task.title === "punkte-ohne-pruefung")?.due, "bis 18:30 Uhr");
  assert.equal(mika.tasks.find((task) => task.title === "heute")?.due, null);
  assert.equal(mika.finished, 1);
  assert.deepEqual(mika.events.map((event) => [event.title, event.time]), [["Zahnarzt", "15:00"]]);
  assert.deepEqual(data.shared.events.map((event) => event.title), ["Grillen"]);
  assert.deepEqual(data.tomorrow.events.map((event) => [event.title, event.person]), [["Schwimmen", "Mika fam1"]]);
  assert.equal(data.shopping.count, 1);
});

test("Geld, Punkte und Notizen verlassen den Server nicht", { skip }, async () => {
  assert.doesNotMatch(JSON.stringify(await getBoardData(id("fam1"), now)), /reward|cents|drachmen|geheime|Geburtstag/i);
});

test("Abhaken bestätigt nicht, löst kein Geld aus und zählt nur einmal", { skip }, async () => {
  for (const name of ["heute", "geld-ohne-pruefung", "punkte-ohne-pruefung"]) assert.equal(await checkOnBoard(access("fam1"), { kind: "task", id: id(name) }), true);
  assert.deepEqual([await statusOf("heute"), await statusOf("geld-ohne-pruefung"), await statusOf("punkte-ohne-pruefung")], ["done", "done", "confirmed"]);
  assert.equal(await checkOnBoard(access("fam1"), { kind: "task", id: id("punkte-ohne-pruefung") }), false);
  assert.equal(await db.moneyTransaction.count({ where: { familyId: id("fam1") } }), 0);
  assert.equal(await db.pointTransaction.count({ where: { familyId: id("fam1") } }), 1);
});

test("fremde Familien und Planungen sind nicht erreichbar", { skip }, async () => {
  assert.equal(await checkOnBoard(access("fam1"), { kind: "task", id: id("fremd") }), false);
  assert.equal(await checkOnBoard(access("fam1"), { kind: "task", id: id("ueberraschung") }), false);
  assert.deepEqual([await statusOf("fremd"), await statusOf("ueberraschung")], ["open", "open"]);
  await checkOnBoard(access("fam1"), { kind: "shopping", id: id("milch-fam2") });
  await checkOnBoard(access("fam1"), { kind: "shopping", id: id("milch-fam1") });
  const items = await db.shoppingItem.findMany({ where: { id: { startsWith: prefix } }, orderBy: { id: "asc" } });
  assert.deepEqual(items.map((item) => [item.checkedAt !== null, item.checkedByUserId]), [[true, null], [false, null]]);
});

test("ein Gerät gilt nur mit seinem Schlüssel und solange der Elternteil Zugang hat", { skip }, async () => {
  assert.equal(await findBoardDevice(undefined), null);
  assert.equal(await findBoardDevice(id("falsch")), null);
  assert.equal((await findBoardDevice(id("token"), now))?.familyId, id("fam1"));
  assert.equal((await db.boardDevice.findFirstOrThrow({ where: { familyId: id("fam1") } })).lastSeenAt.getTime(), now.getTime());
  const link = { userId: id("alex-fam1") };
  await db.familyUser.updateMany({ where: link, data: { role: "viewer" } });
  assert.equal(await findBoardDevice(id("token")), null);
  await db.familyUser.updateMany({ where: link, data: { role: "owner" } });
});

test("nur bekannte Angaben werden angenommen", () => {
  assert.deepEqual(parseBoardCheck({ kind: "task", id: "a", role: "owner" }), { kind: "task", id: "a" });
  for (const input of [null, {}, { kind: "money", id: "a" }, { kind: "task", id: "" }, { kind: "task", id: { not: "" } }]) assert.equal(parseBoardCheck(input), null);
});

test("Feiertage stehen heute und morgen auf der Tafel, sobald ein Bundesland gewählt ist", { skip }, async () => {
  const heiligabend = new Date("2027-12-24T12:00:00.000Z");
  assert.deepEqual((await getBoardData(id("fam1"), heiligabend)).tomorrow.events, []);
  await db.family.update({ where: { id: id("fam1") }, data: { holidayState: "NI" } });
  assert.deepEqual((await getBoardData(id("fam1"), heiligabend)).tomorrow.events.map((event) => event.title), ["1. Weihnachtstag"]);
  assert.deepEqual((await getBoardData(id("fam1"), new Date("2027-12-25T12:00:00.000Z"))).shared.events.map((event) => [event.title, event.time]), [["1. Weihnachtstag", "Feiertag"], ["Weihnachtsferien", "bis Samstag, 8. Januar"]]);
});
