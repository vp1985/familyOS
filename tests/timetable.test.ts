import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { getBoardData } from "../lib/board";
import { db } from "../lib/db";
import { getNextSchool, getSchoolOn, replaceTimetable } from "../lib/timetable";
import { parseTimetable } from "../lib/timetable-input";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `plan-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const wall = (value: string) => new Date(`2027-${value}:00.000Z`);
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
};
const day = (weekday: number, endTime = "13:00", bring: string | null = null) => ({ weekday, startTime: "08:00", endTime, subjects: ["Mathe", "Sport"], bring });
const names = async (family: string, state: string | null, now: string, member?: string) =>
  (await getNextSchool(id(family), state, member && id(member), wall(now))).map((entry) => `${entry.member.name} ${entry.when}`);

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("heim"), name: "A", holidayState: "NI" }, { id: id("fremd"), name: "B" }] });
  for (const [name, familyId, role] of [["Mika", "heim", "child"], ["Noah", "heim", "child"], ["Alex", "heim", "parent"], ["Fremd", "fremd", "child"]] as const) {
    await db.familyMember.create({ data: { id: id(name), familyId: id(familyId), name, role } });
  }
});
after(async () => {
  if (!skip) await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("leere Tage sind schulfrei, halb ausgefüllte ein Fehler", () => {
  assert.deepEqual(parseTimetable(form({ "start-1": "08:00", "end-1": "13:05", "subjects-1": " Mathe \r\n\nDeutsch", "bring-1": "", "start-2": "" })), {
    days: [{ weekday: 1, startTime: "08:00", endTime: "13:05", subjects: ["Mathe", "Deutsch"], bring: null }],
  });
  assert.deepEqual(parseTimetable(form({})), { days: [] });
  const broken: Array<Record<string, string>> = [{ "start-3": "08:00" }, { "subjects-3": "Mathe" }, { "start-3": "25:00", "end-3": "26:00" }, { "start-3": "13:00", "end-3": "08:00" }, { "start-3": "08:00", "end-3": "09:00", "bring-3": "x".repeat(201) }];
  for (const fields of broken) {
    assert.match((parseTimetable(form(fields)) as { error: string }).error, /^Mittwoch/);
  }
});

test("Speichern ersetzt die Woche, nur für Kinder der eigenen Familie", { skip }, async () => {
  assert.equal(await replaceTimetable(id("heim"), id("Mika"), [day(1), day(2)]), true);
  await Promise.all([replaceTimetable(id("heim"), id("Mika"), [day(1), day(5)]), replaceTimetable(id("heim"), id("Mika"), [day(1), day(5)])]);
  assert.deepEqual((await db.schoolDay.findMany({ where: { familyMemberId: id("Mika") }, orderBy: { weekday: "asc" } })).map((entry) => entry.weekday), [1, 5]);
  for (const member of ["Fremd", "Alex"]) assert.equal(await replaceTimetable(id("heim"), id(member), [day(1)]), false);
  assert.equal(await db.schoolDay.count({ where: { familyMemberId: { in: [id("Fremd"), id("Alex")] } } }), 0);
});

test("zeigt heute bis Schulschluss, danach morgen, und pausiert in den Ferien", { skip }, async () => {
  const week = [1, 2, 3, 4, 5];
  await replaceTimetable(id("heim"), id("Mika"), week.map((weekday) => day(weekday)));
  await replaceTimetable(id("heim"), id("Noah"), week.map((weekday) => day(weekday, "15:30")));
  await replaceTimetable(id("fremd"), id("Fremd"), week.map((weekday) => day(weekday)));
  // Montag, 11.1.2027: erster Schultag nach den Weihnachtsferien.
  assert.deepEqual(await names("heim", "NI", "01-11T07:00"), ["Mika heute", "Noah heute"]);
  assert.deepEqual(await names("heim", "NI", "01-11T13:00"), ["Noah heute", "Mika morgen"]);
  assert.deepEqual(await names("heim", "NI", "01-11T13:00", "Mika"), ["Mika morgen"]);
  assert.deepEqual(await names("heim", "NI", "01-10T18:00"), ["Mika morgen", "Noah morgen"]);
  assert.deepEqual(await names("heim", "NI", "01-08T07:00"), []);
  assert.deepEqual(await names("heim", null, "01-08T07:00"), ["Mika heute", "Noah heute"]);
  assert.deepEqual(await names("heim", "NI", "01-15T16:00"), []); // Freitagnachmittag
  await db.familyMember.update({ where: { id: id("Noah") }, data: { archivedAt: new Date() } });
  assert.equal((await getSchoolOn(id("heim"), "NI", wall("01-11T00:00"))).length, 1);
  await db.familyMember.update({ where: { id: id("Noah") }, data: { archivedAt: null } });
});

test("die Tafel zeigt Schule heute beim Kind und morgen für alle", { skip }, async () => {
  await replaceTimetable(id("heim"), id("Mika"), [day(1), day(2, "12:00", "Sportzeug")]);
  await replaceTimetable(id("heim"), id("Noah"), [day(1, "15:30")]);
  const board = await getBoardData(id("heim"), new Date("2027-01-11T13:00:00.000Z")); // 14 Uhr in Berlin
  const events = Object.fromEntries(board.members.map((member) => [member.name, member.events.map((event) => `${event.title} ${event.time}`)]));
  assert.deepEqual(events, { Alex: [], Mika: [], Noah: ["Schule 08:00–15:30 Uhr"] });
  assert.deepEqual(board.tomorrow.events.map((event) => [event.title, event.time]), [["Schule: Mika", "08:00–12:00 Uhr · 🎒 Sportzeug"]]);
});
