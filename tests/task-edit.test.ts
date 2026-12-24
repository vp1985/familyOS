import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { isInvalidInput, parseTaskTemplateInput, updateTaskSeriesWithTransaction } from "../lib/tasks";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `edit-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const familyId = id("fam");
const now = new Date("2026-03-10T09:00:00.000Z");
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

function input(fields: Record<string, string | string[]>) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ title: "Müll", category: "Haushalt", startsAt: "2026-03-09", recurrenceType: "daily", familyMemberId: [id("mia")], ...fields })) {
    for (const entry of [value].flat()) form.append(name, entry);
  }
  const parsed = parseTaskTemplateInput(form);
  assert.ok(!isInvalidInput(parsed));
  return parsed;
}
const save = (templateId: string, fields: Record<string, string | string[]>, family = familyId) =>
  db.$transaction((tx) => updateTaskSeriesWithTransaction(tx, family, templateId, input(fields), now));
const occurrences = (templateId: string) => db.taskOccurrence.findMany({ where: { taskTemplateId: templateId }, include: { subtasks: true }, orderBy: [{ dueAt: "asc" }, { familyMemberId: "asc" }] });

async function series(name: string, dates: string[], extra: object = {}) {
  const template = await db.taskTemplate.create({
    data: {
      familyId, title: "Müll", category: "Haushalt", createdByUserId: id("user"), recurrenceType: "daily", startsAt: day("2026-03-09"), generatedUntil: day("2026-03-13"),
      assignments: { create: { familyMemberId: id("mia") } }, ...extra,
    },
  });
  for (const date of dates) await db.taskOccurrence.create({ data: { id: id(`${name}-${date}`), familyId, taskTemplateId: template.id, familyMemberId: id("mia"), titleSnapshot: "Müll", dueAt: day(date) } });
  return template.id;
}

before(async () => {
  if (skip) return;
  await db.user.create({ data: { id: id("user"), email: `${prefix}@example.test`, name: "Test", passwordHash: "x" } });
  await db.family.createMany({ data: [{ id: familyId, name: "A" }, { id: id("fremd"), name: "B" }] });
  await db.familyMember.createMany({ data: ["mia", "noah"].map((name) => ({ id: id(name), familyId, name, role: "child" as const })) });
});

after(async () => {
  if (skip) return;
  await db.taskTimeEntry.deleteMany({ where: { familyId } });
  await db.family.deleteMany({ where: { id: { in: [familyId, id("fremd")] } } });
  await db.user.delete({ where: { id: id("user") } });
  await db.$disconnect();
});

test("Text und Belohnung ändern: offene Termine ziehen mit, bestätigte und gelöschte bleiben", { skip }, async () => {
  // Der 12. fehlt, weil er einzeln gelöscht wurde.
  const template = await series("text", ["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-13"]);
  await db.taskOccurrence.update({ where: { id: id("text-2026-03-09") }, data: { status: "confirmed", drachmenReward: 1 } });
  assert.equal(await save(template, { title: "Müll raus", drachmenReward: "7", dueTime: "18:30", subtask: ["Bio", "Papier"] }), true);

  const items = await occurrences(template);
  assert.deepEqual(items.map((item) => item.dueAt?.toISOString().slice(0, 16)), ["2026-03-09T00:00", "2026-03-10T18:30", "2026-03-11T18:30", "2026-03-13T18:30"]);
  assert.deepEqual(items.map((item) => item.titleSnapshot), ["Müll", "Müll raus", "Müll raus", "Müll raus"]);
  assert.deepEqual(items.map((item) => item.drachmenReward), [1, 7, 7, 7]);
  assert.equal(items[1].id, id("text-2026-03-10"));
  assert.equal(items[1].subtasks.length, 2);
});

test("Zeitplan ändern ersetzt künftige Termine, behält verknüpfte und legt nichts doppelt an", { skip }, async () => {
  const template = await series("plan", ["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-12"]);
  await db.taskOccurrence.update({ where: { id: id("plan-2026-03-11") }, data: { status: "done" } });
  await db.checklistInstance.create({ data: { familyId, taskOccurrenceId: id("plan-2026-03-12"), titleSnapshot: "L", categorySnapshot: "x", kindSnapshot: "GENERAL", createdByUserId: id("user") } });
  // 2026-03-11 ist ein Mittwoch.
  await save(template, { recurrenceType: "weekdays", weekday: ["3"] });
  const dates = (await occurrences(template)).map((item) => item.dueAt?.toISOString().slice(5, 10));
  assert.deepEqual(dates, ["03-09", "03-11", "03-12", "03-18", "03-25", "04-01", "04-08"]);
});

test("Personen tauschen: neue bekommen Termine, offene der entfernten verschwinden", { skip }, async () => {
  const template = await series("wer", ["2026-03-10", "2026-03-11"]);
  await db.taskOccurrence.update({ where: { id: id("wer-2026-03-10") }, data: { status: "done" } });
  await save(template, { familyMemberId: [id("noah")] });
  const items = await occurrences(template);
  assert.deepEqual(items.filter((item) => item.familyMemberId === id("mia")).map((item) => item.status), ["done"]);
  assert.deepEqual(items.filter((item) => item.familyMemberId === id("noah")).map((item) => item.dueAt?.toISOString().slice(8, 10)), ["10", "11", "12", "13"]);
});

test("Einmalige Aufgabe behält ihren Termin-Eintrag, erfasster Lohn steht fest", { skip }, async () => {
  const template = await series("einmal", ["2026-03-09"], { recurrenceType: "once" });
  const only = id("einmal-2026-03-09");
  await db.taskOccurrence.update({ where: { id: only }, data: { status: "in_progress", payMode: "HOURLY_RATE", hourlyRateCents: 600 } });
  await db.taskTimeEntry.create({ data: { familyId, taskOccurrenceId: only, childId: id("mia"), source: "MANUAL", status: "COMPLETED", startedAt: now, endedAt: now, payMode: "HOURLY_RATE", hourlyRateCents: 600 } });
  await save(template, { recurrenceType: "once", startsAt: "2026-03-15", title: "Garage", payMode: "HOURLY_RATE", hourlyRateEuro: "9" });
  const items = await occurrences(template);
  assert.equal(items.length, 1);
  assert.deepEqual([items[0].id, items[0].titleSnapshot, items[0].status, items[0].dueAt?.toISOString().slice(0, 10), items[0].hourlyRateCents], [only, "Garage", "in_progress", "2026-03-15", 600]);
});

test("Fremde Familie und beendete Serie bleiben unverändert", { skip }, async () => {
  const template = await series("fremd", ["2026-03-10"]);
  assert.equal(await save(template, { title: "Nein" }, id("fremd")), false);
  await db.taskTemplate.update({ where: { id: template }, data: { isActive: false } });
  assert.equal(await save(template, { title: "Nein" }), false);
  assert.equal((await occurrences(template))[0].titleSnapshot, "Müll");
});

test("Einmalig in Serie umwandeln: alter Start zählt nicht, keine doppelten Termine", { skip }, async () => {
  const template = await series("wechsel", ["2026-03-01"], { recurrenceType: "once", startsAt: day("2026-03-01") });
  await save(template, { startsAt: "2026-03-01", endsAt: "2026-03-12" });
  assert.deepEqual((await occurrences(template)).map((item) => item.dueAt?.toISOString().slice(5, 10)), ["03-10", "03-11", "03-12"]);
});
