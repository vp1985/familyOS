import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after } from "node:test";
import { getBirthdays, getBirthdaysOn, getUpcomingBirthdays, parseBirthdayInput, parseOptionalBirthday, sortByNextBirthday, type Birthday } from "../lib/birthdays";
import { getBoardData } from "../lib/board";
import { db } from "../lib/db";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const familyId = `birthdays-${randomUUID()}`;
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const person = (name: string, month: number, dayOfMonth: number, year: number | null = null): Birthday => ({ id: name, name, day: dayOfMonth, month, year, fromProfile: false });
const titles = (birthdays: Birthday[], date: string) => getBirthdaysOn(birthdays, day(date)).map(({ title }) => title);

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: familyId } } });
    await db.user.deleteMany({ where: { id: familyId } });
  }
  await db.$disconnect();
});

test("das Alter zählt zum gezeigten Jahr, ohne Jahrgang steht keins da", () => {
  const all = [person("Mika", 3, 12, 2018), person("Oma", 3, 12)];
  assert.deepEqual(titles(all, "2027-03-12"), ["Mika wird 9", "Oma"]);
  assert.deepEqual(titles(all, "2030-03-12"), ["Mika wird 12", "Oma"]);
  assert.deepEqual(titles(all, "2018-03-12"), ["Oma"]);
  assert.deepEqual(titles(all, "2027-03-13"), []);
});

test("der 29. Februar rückt ohne Schaltjahr auf den 1. März", () => {
  const leap = [person("Ole", 2, 29, 2020)];
  assert.deepEqual(titles(leap, "2028-02-29"), ["Ole wird 8"]);
  assert.deepEqual(titles(leap, "2028-03-01"), []);
  assert.deepEqual(titles(leap, "2027-02-28"), []);
  assert.deepEqual(titles(leap, "2027-03-01"), ["Ole wird 7"]);
});

test("die Startseite zeigt heute und sieben Tage voraus, auch über Silvester", () => {
  const all = [person("Heute", 12, 28), person("Morgen", 12, 29), person("Bald", 1, 4, 1950), person("Später", 1, 5), person("Gestern", 12, 27)];
  assert.deepEqual(getUpcomingBirthdays(all, new Date("2027-12-28T22:15:00.000Z")).map(({ title, when }) => [title, when]), [
    ["Heute", "Heute"], ["Morgen", "Morgen"], ["Bald wird 78", "Dienstag, 4. Januar"],
  ]);
  assert.deepEqual(sortByNextBirthday(all, day("2027-12-28")).map(({ name }) => name), ["Heute", "Morgen", "Bald", "Später", "Gestern"]);
});

test("erfundene Tage, Jahre und Geburten in der Zukunft gelten nicht", () => {
  const input = { day: "29", month: "2", year: "" };
  const parse = (changes: object) => parseBirthdayInput({ ...input, ...changes }, "2027-01-02");
  assert.deepEqual(parse({}), { day: 29, month: 2, year: null });
  assert.equal(parse({ year: "1952" })?.year, 1952);
  assert.equal(parse({ day: "2", month: "1", year: "2027" })?.year, 2027);
  for (const wrong of [{ year: "1953" }, { day: "31", month: "4" }, { day: "0" }, { month: "13" }, { month: "" }, { day: "1.5" }, { year: "1899" }, { year: "x" }, { day: "3", month: "1", year: "2027" }]) {
    assert.equal(parse(wrong), null, JSON.stringify(wrong));
  }
  assert.equal(parseOptionalBirthday({ day: "", month: "", year: "" }), null);
  for (const partly of [{ day: "3" }, { year: "1950" }, { day: "31", month: "2" }]) assert.equal(parseOptionalBirthday(partly), undefined, JSON.stringify(partly));
  assert.deepEqual(parseOptionalBirthday({ day: "3", month: "4", year: "" }), { day: 3, month: 4, year: null });
});

test("Profile und andere Menschen stehen auf der Tafel, Archivierte und fremde Familien nicht", { skip }, async () => {
  const other = `${familyId}-2`;
  for (const id of [familyId, other]) await db.family.create({ data: { id, name: "Test" } });
  await db.familyMember.createMany({ data: [
    { familyId, name: "Mika", role: "child", birthday: day("2018-03-12") },
    { familyId, name: "Weg", role: "child", birthday: day("2018-03-12"), archivedAt: new Date() },
    { familyId, name: "Ohne", role: "child" },
  ] });
  await db.user.create({ data: { id: familyId, name: "Alex", email: `${familyId}@example.test`, passwordHash: "x" } });
  const mika = await db.familyMember.findFirstOrThrow({ where: { familyId, name: "Mika" } });
  await db.relationshipContact.createMany({ data: [
    { familyId, createdByUserId: familyId, name: "Oma", birthDay: 13, birthMonth: 3, birthYear: 1950 },
    { familyId, createdByUserId: familyId, name: "Ohne Geburtstag" },
    { familyId, createdByUserId: familyId, name: "Mika", familyMemberId: mika.id, birthDay: 1, birthMonth: 1 },
    { familyId: other, createdByUserId: familyId, name: "Fremd", birthDay: 12, birthMonth: 3 },
  ] });
  assert.deepEqual((await getBirthdays(familyId)).map(({ name, fromProfile }) => [name, fromProfile]), [["Mika", true], ["Oma", false]]);
  const board = await getBoardData(familyId, new Date("2027-03-12T10:00:00.000Z"));
  assert.deepEqual(board.shared.events.map(({ title }) => title), ["🎂 Mika wird 9"]);
  assert.deepEqual(board.tomorrow.events.map(({ title }) => title), ["🎂 Oma wird 77"]);
});
