import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { changeHolidayState, isInvalidInput, parseTaskTemplateInput, refreshTaskSeries, updateTaskSeriesWithTransaction } from "../lib/tasks";

// Osterferien in Niedersachsen: 22.3. bis 3.4.2027, Karfreitag am 26.3., Ostermontag am 29.3.
const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `pause-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const day = (value: string) => new Date(`2027-${value}T00:00:00.000Z`);
const noon = (value: string) => new Date(`2027-${value}T12:00:00.000Z`);

function parse(fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ title: "Ranzen", category: "Schule", startsAt: "2027-03-18", recurrenceType: "daily", familyMemberId: id("mia"), ...fields })) form.append(name, value);
  const parsed = parseTaskTemplateInput(form);
  assert.ok(!isInvalidInput(parsed));
  return parsed;
}
const series = (familyId: string, extra: object = {}) => db.taskTemplate.create({
  data: {
    familyId, title: "Ranzen", category: "Schule", createdByUserId: id("user"), recurrenceType: "daily", startsAt: day("03-18"), generatedUntil: day("03-17"), pausesOnHolidays: true,
    assignments: { create: { familyMemberId: id("mia") } }, ...extra,
  },
});
const tasks = (taskTemplateId: string) => db.taskOccurrence.findMany({ where: { taskTemplateId }, orderBy: { dueAt: "asc" } });
const days = async (templateId: string) => (await tasks(templateId)).map(({ dueAt }) => dueAt!.toISOString().slice(5, 10));
const family = async (name: string, holidayState: string | null) => (await db.family.create({ data: { id: id(name), name, holidayState } })).id;

before(async () => {
  if (skip) return;
  await db.user.create({ data: { id: id("user"), email: `${prefix}@example.test`, name: "Test", passwordHash: "x" } });
  await family("heim", null);
  await db.familyMember.create({ data: { id: id("mia"), familyId: id("heim"), name: "Mia", role: "child" } });
});
after(async () => {
  if (skip) return;
  await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.user.delete({ where: { id: id("user") } });
  await db.$disconnect();
});

test("der Haken gilt nur für Serien", () => {
  assert.equal(parse({ pausesOnHolidays: "on" }).pausesOnHolidays, true);
  assert.equal(parse({}).pausesOnHolidays, false);
  assert.equal(parse({ pausesOnHolidays: "on", recurrenceType: "once" }).pausesOnHolidays, false);
});

test("in den Ferien entstehen keine Aufgaben, ohne Haken schon", { skip }, async () => {
  const familyId = await family("neu", "NI");
  const paused = await series(familyId);
  const always = await series(familyId, { pausesOnHolidays: false });
  await refreshTaskSeries(familyId, noon("03-18"));
  const expected = ["03-18", "03-19", "03-20", "03-21", "04-04", "04-05"];
  assert.deepEqual((await days(paused.id)).slice(0, 6), expected);
  assert.equal((await days(paused.id)).at(-1), "04-17");
  assert.equal((await days(always.id)).length, 31);
});

test("die letzte offene Aufgabe vor den Ferien gilt als verpasst, sobald ein Termin ausfällt", { skip }, async () => {
  const familyId = await family("verpasst", "NI");
  // Nur freitags: Der nächste Termin wäre Karfreitag.
  const template = await series(familyId, { recurrenceType: "weekdays", weekdays: [5] });
  const other = await series(familyId, { recurrenceType: "weekdays", weekdays: [5], pausesOnHolidays: false });
  await refreshTaskSeries(familyId, noon("03-18"));
  const status = async () => (await tasks(template.id))[0].status;
  await refreshTaskSeries(familyId, noon("03-25"));
  assert.equal(await status(), "open");
  await refreshTaskSeries(familyId, noon("03-26"));
  assert.equal(await status(), "missed");
  assert.deepEqual(await days(template.id), ["03-19", "04-09", "04-16", "04-23"]);
  assert.ok((await tasks(template.id)).slice(1).every((task) => task.status === "open"));
  assert.equal((await tasks(other.id))[0].status, "missed");
});

test("ein anderes Bundesland gleicht eingetragene Termine ab, einzeln gelöschte bleiben weg", { skip }, async () => {
  const familyId = await family("land", null);
  const template = await series(familyId);
  const always = await series(familyId, { pausesOnHolidays: false });
  await refreshTaskSeries(familyId, noon("03-18"));
  assert.equal((await tasks(template.id)).length, 31);
  await db.taskOccurrence.deleteMany({ where: { taskTemplateId: template.id, dueAt: day("03-19") } });
  await db.taskOccurrence.updateMany({ where: { taskTemplateId: template.id, dueAt: day("03-23") }, data: { status: "done" } });

  await changeHolidayState(familyId, "NI", noon("03-18"));
  assert.deepEqual((await days(template.id)).slice(0, 5), ["03-18", "03-20", "03-21", "03-23", "04-04"]);
  await changeHolidayState(familyId, "BY", noon("03-18"));
  const bavaria = await days(template.id);
  assert.ok(!bavaria.includes("03-26") && !bavaria.includes("03-29") && !bavaria.includes("03-19"));
  assert.equal(bavaria.length, 28);
  await changeHolidayState(familyId, null, noon("03-18"));
  const all = await days(template.id);
  assert.equal(all.length, 30);
  assert.equal(new Set(all).size, 30);
  assert.equal((await tasks(always.id)).length, 31);
  assert.equal((await db.family.findUniqueOrThrow({ where: { id: familyId } })).holidayState, null);
});

test("Haken nachträglich setzen und wieder entfernen", { skip }, async () => {
  const familyId = await family("haken", "NI");
  const template = await series(familyId, { pausesOnHolidays: false });
  await refreshTaskSeries(familyId, noon("03-18"));
  const save = (fields: Record<string, string>) => db.$transaction((tx) => updateTaskSeriesWithTransaction(tx, familyId, template.id, parse(fields), noon("03-18")));
  assert.ok(await save({ pausesOnHolidays: "on" }));
  assert.ok(!(await days(template.id)).includes("03-22") && (await days(template.id)).includes("04-04"));
  assert.ok(await save({}));
  assert.equal((await days(template.id)).length, 31);
});

test("Landwechsel und Nachtragen gleichzeitig ergeben einen stimmigen Plan", { skip }, async () => {
  const familyId = await family("gleichzeitig", null);
  const templates = await Promise.all(Array.from({ length: 6 }, () => series(familyId)));
  await Promise.all([refreshTaskSeries(familyId, noon("03-18")), changeHolidayState(familyId, "NI", noon("03-18")), refreshTaskSeries(familyId, noon("03-18"))]);
  await refreshTaskSeries(familyId, noon("03-18"));
  for (const template of templates) {
    const result = await days(template.id);
    assert.equal(result.length, 18);
    assert.equal(new Set(result).size, 18);
  }
});
