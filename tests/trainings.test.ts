import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { db } from "../lib/db";
import { getWeekTrainings, loadTrainingCalendar, syncAllTrainings, syncFamilyTrainings, trainingLabel, trainingUrl } from "../lib/trainings";
import { fakeTrainingToken, startFakeVeraVital, workout } from "./fake-veravital";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `training-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const fam = id("fam");
// Mittwoch, 16 Uhr in Berlin
const now = new Date("2027-01-06T15:00:00.000Z");
const at = (text: string) => new Date(`${text}:00.000Z`);
const savedUrl = process.env.VERAVITAL_URL;
let fake: Awaited<ReturnType<typeof startFakeVeraVital>>;

const addTask = (name: string, dueAt: string, data: { doneByTraining?: boolean; requiresConfirmation?: boolean; moneyRewardCents?: number; member?: string } = {}) => db.taskTemplate.create({ data: {
  id: id(name), familyId: fam, title: name, category: "x", createdByUserId: id("alex"), doneByTraining: data.doneByTraining ?? true,
  occurrences: { create: { id: id(name), familyId: fam, familyMemberId: id(data.member ?? "mika"), titleSnapshot: name, dueAt: at(dueAt), requiresConfirmation: data.requiresConfirmation ?? true, moneyRewardCents: data.moneyRewardCents } },
} });
const statusOf = async (name: string) => (await db.taskOccurrence.findUniqueOrThrow({ where: { id: id(name) } })).status;

before(async () => {
  if (skip) return;
  fake = await startFakeVeraVital();
  process.env.VERAVITAL_URL = fake.url;
  await db.user.create({ data: { id: id("alex"), name: "Alex", email: `${id("alex")}@example.test`, passwordHash: "x" } });
  await db.family.createMany({ data: [{ id: fam, name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: [
    { id: id("mika"), familyId: fam, name: "Mika", role: "child", trainingPersonId: "vv-mika" },
    { id: id("alex-p"), familyId: fam, name: "Alex", role: "parent", trainingPersonId: "vv-alex" },
    { id: id("lina"), familyId: fam, name: "Lina", role: "child" },
    { id: id("fremd"), familyId: id("fam2"), name: "Mika", role: "child", trainingPersonId: "vv-mika" },
  ] });
  await db.trainingLink.create({ data: { familyId: fam, token: fakeTrainingToken, people: [] } });
});
beforeEach(async () => {
  if (skip) return;
  await db.training.deleteMany({ where: { familyId: fam } });
  await db.taskTemplate.deleteMany({ where: { familyId: fam } });
  await db.trainingLink.update({ where: { familyId: fam }, data: { token: fakeTrainingToken, lastError: null } });
  Object.assign(fake.state, { workouts: [], entries: [], versions: [1, 2], reply: null, asked: [] });
});
after(async () => {
  if (skip) return;
  if (savedUrl === undefined) delete process.env.VERAVITAL_URL; else process.env.VERAVITAL_URL = savedUrl;
  await fake.stop();
  await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("Schlüssel gehen nur verschlüsselt aus dem Haus", () => {
  assert.equal(trainingUrl({}), null);
  assert.equal(trainingUrl({ VERAVITAL_URL: "http://192.168.1.5:3081" }), null);
  assert.equal(trainingUrl({ VERAVITAL_URL: "https://veravital.example.test/login" })?.href, "https://veravital.example.test/api/familyos/workouts");
  assert.equal(trainingLabel({ days: 1, minutes: 30 }), "1 Tag · 30 Min.");
  assert.equal(trainingLabel({ days: 0, minutes: 0 }), "noch nicht");
});

test("die Woche zählt ab Montag nach Berliner Zeit, nur für zugeordnete Personen", { skip }, async () => {
  fake.state.workouts = [
    workout("so", "vv-mika", at("2027-01-03T22:59")), workout("mo", "vv-mika", at("2027-01-03T23:01"), 20),
    workout("mi1", "vv-mika", at("2027-01-06T08:00"), 30), workout("mi2", "vv-mika", at("2027-01-06T10:00"), 15),
    workout("unbekannt", "vv-gast", at("2027-01-06T10:00")),
  ];
  assert.equal(await syncFamilyTrainings(fam, now), null);
  const week = await getWeekTrainings(fam, undefined, now);
  assert.deepEqual(week.map(({ name, days, minutes }) => [name, days, minutes]).sort(), [["Alex", 0, 0], ["Mika", 2, 65]]);
  assert.deepEqual((await getWeekTrainings(fam, id("lina"), now)), []);
  assert.deepEqual(await getWeekTrainings(id("fam2"), undefined, now), []);
  assert.equal(await db.training.count({ where: { familyId: fam } }), 4);
  assert.equal(fake.state.asked[0], "2026-12-23T15:00:00.000Z");
});

test("gelöschte und geänderte Trainings ziehen nach, ältere bleiben", { skip }, async () => {
  fake.state.workouts = [workout("alt", "vv-mika", at("2026-12-30T10:00")), workout("neu", "vv-mika", at("2027-01-05T10:00"))];
  await syncFamilyTrainings(fam, now);
  fake.state.workouts = [workout("neu", "vv-mika", at("2027-01-05T10:00"), 50)];
  await syncFamilyTrainings(fam, new Date("2027-01-15T10:00:00.000Z"));
  assert.deepEqual((await db.training.findMany({ where: { familyId: fam }, orderBy: { endedAt: "asc" } })).map((row) => [row.externalId, row.minutes]), [["alt", 30], ["neu", 50]]);
  fake.state.workouts = [];
  await syncFamilyTrainings(fam, now);
  assert.equal(await db.training.count({ where: { familyId: fam } }), 0);
});

test("ein Training meldet genau eine passende Aufgabe vom selben Tag", { skip }, async () => {
  await addTask("sport", "2027-01-06T17:00");
  await addTask("sport2", "2027-01-06T19:00");
  await addTask("gestern", "2027-01-05T17:00");
  await addTask("zimmer", "2027-01-06T12:00", { doneByTraining: false });
  await addTask("lina", "2027-01-06T12:00", { member: "lina" });
  fake.state.workouts = [workout("kurz", "vv-mika", at("2027-01-06T08:00"), 5)];
  await syncFamilyTrainings(fam, now);
  assert.equal(await statusOf("sport"), "open");

  fake.state.workouts.push(workout("echt", "vv-mika", at("2027-01-06T10:00")));
  await Promise.all([syncFamilyTrainings(fam, now), syncFamilyTrainings(fam, now)]);
  assert.deepEqual(await Promise.all(["sport", "sport2", "gestern", "zimmer", "lina"].map(statusOf)), ["done", "open", "open", "open", "open"]);

  // „Stimmt nicht“ der Eltern gilt: Dasselbe Training meldet nicht noch einmal.
  await db.taskOccurrence.update({ where: { id: id("sport") }, data: { status: "open", doneAt: null } });
  await syncFamilyTrainings(fam, now);
  assert.equal(await statusOf("sport"), "open");
});

test("beim Verbinden werden keine alten Aufgaben abgehakt, gestern zählt noch", { skip }, async () => {
  await addTask("vorgestern", "2027-01-04T17:00");
  await addTask("gestern", "2027-01-05T17:00");
  // 23:30 Uhr am Montag und 00:30 Uhr am Dienstag in Berlin
  fake.state.workouts = [{ ...workout("a", "vv-mika", at("2027-01-04T22:30")), name: " " }, workout("b", "vv-mika", at("2027-01-04T23:30"))];
  assert.equal(await syncFamilyTrainings(fam, now), null);
  assert.deepEqual([await statusOf("vorgestern"), await statusOf("gestern")], ["open", "done"]);
  assert.equal(await db.training.count({ where: { familyId: fam, name: "Ohne Namen" } }), 1);
});

test("Geld gibt es erst nach Bestätigung, ohne Geld gilt die Einstellung der Aufgabe", { skip }, async () => {
  await addTask("bezahlt", "2027-01-06T17:00", { requiresConfirmation: false, moneyRewardCents: 100 });
  fake.state.workouts = [workout("a", "vv-mika", at("2027-01-06T10:00"))];
  await syncFamilyTrainings(fam, now);
  assert.equal(await statusOf("bezahlt"), "done");
  assert.equal(await db.moneyTransaction.count({ where: { familyId: fam } }), 0);

  await addTask("frei", "2027-01-06T17:00", { requiresConfirmation: false });
  fake.state.workouts.push(workout("b", "vv-mika", at("2027-01-06T11:00")));
  await syncFamilyTrainings(fam, now);
  assert.equal(await statusOf("frei"), "confirmed");
});

test("Störungen löschen nichts und werden vermerkt", { skip }, async () => {
  fake.state.workouts = [workout("a", "vv-mika", at("2027-01-06T10:00"))];
  await syncFamilyTrainings(fam, now);
  const error = async () => (await db.trainingLink.findUniqueOrThrow({ where: { familyId: fam } })).lastError;
  for (const [reply, expected] of [
    [{ status: 502, body: "x" }, "offline"], [{ status: 200, body: "<html>" }, "format"], [{ status: 200, body: JSON.stringify({ version: 2, members: [], workouts: [] }) }, "format"],
  ] as const) {
    fake.state.reply = reply;
    assert.equal(await syncFamilyTrainings(fam, now), expected);
    assert.equal(await error(), expected);
  }
  fake.state.reply = null;
  await db.trainingLink.update({ where: { familyId: fam }, data: { token: "vv_getrennt" } });
  assert.equal(await syncAllTrainings(now, { familyId: fam }), 1);
  assert.equal(await error(), "key");
  assert.equal(await db.training.count({ where: { familyId: fam } }), 1);
});

test("der Trainingskalender holt den Monat frisch und gibt nur die erlaubte Person heraus", { skip }, async () => {
  const january = { start: at("2027-01-01T00:00"), end: at("2027-02-01T00:00") };
  const exercises = [{ name: "Kniebeugen", sets: [{ reps: 10, weightKg: 40, durationSec: null }] }];
  fake.state.workouts = [{ ...workout("m", "vv-mika", at("2027-01-06T10:00")), exercises }, { ...workout("a", "vv-alex", at("2027-01-07T10:00")), exercises }];
  fake.state.entries = [{ id: "e", memberId: "vv-mika", name: "Dehnen", at: "2027-01-08T11:00:00.000Z", sets: null, reps: null, durationSec: 600 }];
  const load = (childMemberId: string | null, person?: string, ownMemberId?: string) => loadTrainingCalendar(fam, { childMemberId, person, ownMemberId }, january);

  const child = await load(id("mika"), id("alex-p"));
  assert.deepEqual([child.people.map(({ name }) => name), child.person, Object.keys(child.days)], [["Mika"], id("mika"), ["2027-01-06", "2027-01-08"]]);
  assert.ok(!JSON.stringify(child).includes("vv-"));
  assert.equal(fake.state.asked[0], "2026-12-31T23:00:00.000Z");
  assert.deepEqual(await load(id("lina"), id("mika")), { connected: true, people: [], person: null, days: {}, error: null });

  assert.deepEqual(Object.keys((await load(null, undefined, id("alex-p"))).days), ["2027-01-07"]);
  assert.equal((await load(null, id("mika"))).person, id("mika"));
  assert.notEqual((await load(null, id("fremd"))).person, id("fremd"));
  assert.equal((await loadTrainingCalendar(id("fam2"), { childMemberId: null }, january)).connected, false);
  assert.equal(await db.training.count({ where: { familyId: fam } }), 0);

  fake.state.versions = [1];
  assert.deepEqual([(await load(null)).error, (await load(null)).days], ["format", {}]);
  fake.state.reply = { status: 502, body: "x" };
  assert.equal((await load(null)).error, "offline");
  await db.trainingLink.update({ where: { familyId: fam }, data: { token: "vv_getrennt" } });
  assert.equal((await load(null)).error, "key");
});
