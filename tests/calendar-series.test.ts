import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { isInvalidInput, parseRepeatInput } from "../lib/calendar";
import { recurrenceStarts } from "../lib/calendar-recurrence";
import { createEvents, deleteFollowing, extendCalendarSeries, turnIntoSeries, updateFollowing, type EventData } from "../lib/calendar-series";
import { db } from "../lib/db";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const id = `serie-${randomUUID()}`;
const owner = { familyId: id, createdByUserId: id };
const now = new Date("2027-01-01T12:00:00.000Z");
const wall = (text: string) => new Date(`${text}:00.000Z`);
const day = (text: string) => wall(`${text}T00:00`);
const training = (startsAt: string, data: Partial<EventData> = {}): EventData => ({
  title: "Training", description: null, location: null, startsAt: wall(startsAt), endsAt: new Date(wall(startsAt).getTime() + 90 * 60_000), allDay: false, familyMemberId: null, ...data,
});
const list = async () => (await db.calendarEvent.findMany({ where: { familyId: id }, orderBy: { startsAt: "asc" } }));
const show = async () => (await list()).map((event) => `${event.startsAt.toISOString().slice(5, 16)} ${event.title}`);
const at = async (index: number) => {
  const event = (await list())[index];
  return { id: event.id, startsAt: event.startsAt, seriesId: event.seriesId! };
};
const keys = (...args: Parameters<typeof recurrenceStarts>) => recurrenceStarts(...args).map((date) => date.toISOString().slice(0, 10));

before(async () => {
  if (skip) return;
  await db.family.create({ data: { id, name: "Serie" } });
  await db.user.create({ data: { id, name: "Alex", email: `${id}@example.test`, passwordHash: "x" } });
});
beforeEach(async () => {
  if (skip) return;
  await db.calendarEvent.deleteMany({ where: { familyId: id } });
  await db.calendarSeries.deleteMany({ where: { familyId: id } });
});
after(async () => {
  if (skip) return;
  await db.family.delete({ where: { id } });
  await db.user.delete({ where: { id } });
  await db.$disconnect();
});

test("Rhythmen", () => {
  assert.deepEqual(keys(wall("2027-01-01T16:00"), "weekdays", day("2027-01-01"), day("2027-01-06")), ["2027-01-01", "2027-01-04", "2027-01-05"]);
  assert.deepEqual(keys(wall("2026-12-29T16:00"), "biweekly", day("2027-01-01"), day("2027-02-01")), ["2027-01-12", "2027-01-26"]);
  // Kurze Monate nehmen den letzten Tag, danach gilt wieder der 31.
  assert.deepEqual(keys(wall("2028-01-31T16:00"), "monthly", day("2028-01-01"), day("2028-05-01")), ["2028-01-31", "2028-02-29", "2028-03-31", "2028-04-30"]);
  assert.deepEqual(keys(wall("2028-02-29T00:00"), "yearly", day("2028-01-01"), day("2033-01-01")), ["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  assert.deepEqual(recurrenceStarts(wall("2027-01-05T16:30"), "monthly", day("2027-02-01"), day("2027-03-01")), [wall("2027-02-05T16:30")]);
});

test("Eingaben für die Wiederholung", () => {
  const start = wall("2027-01-05T16:00");
  assert.equal(parseRepeatInput({ frequency: "", until: "2027-02-01" }, start), null);
  assert.deepEqual(parseRepeatInput({ frequency: "weekly" }, start), { frequency: "weekly", until: null });
  assert.deepEqual(parseRepeatInput({ frequency: "weekly", until: "2027-01-05" }, start), { frequency: "weekly", until: day("2027-01-05") });
  for (const input of [{ frequency: "weekly", until: "2027-01-04" }, { frequency: "weekly", until: "2027-02-31" }, { frequency: "stündlich" }]) assert.ok(isInvalidInput(parseRepeatInput(input, start)));
});

test("eine Serie endet am letzten Tag, ohne Ende reicht sie zwei Jahre", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), { frequency: "weekly", until: day("2027-01-19") }, now);
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-12T16:00 Training", "01-19T16:00 Training"]);
  assert.equal((await list())[2].endsAt?.toISOString(), "2027-01-19T17:30:00.000Z");
  assert.equal(await extendCalendarSeries(new Date("2030-01-01"), { familyId: id }), 0);

  await createEvents(owner, training("2027-01-05T18:00", { title: "Chor" }), { frequency: "monthly", until: null }, now);
  assert.equal((await list()).at(-1)!.startsAt.toISOString(), "2029-03-05T18:00:00.000Z");
});

test("Verlängern trägt nichts doppelt ein und holt Gelöschtes nicht zurück", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), { frequency: "monthly", until: null }, now);
  const before = (await list()).length;
  await db.calendarEvent.delete({ where: { id: (await at(1)).id } });
  const later = new Date("2027-04-01T12:00:00.000Z");
  const added = await Promise.all([extendCalendarSeries(later, { familyId: id }), extendCalendarSeries(later, { familyId: id })]);
  assert.equal(added[0] + added[1], 3);
  assert.equal((await list()).length, before + 2);
  assert.equal(await extendCalendarSeries(later, { familyId: id }), 0);
  assert.ok(!(await list()).some((event) => event.startsAt.toISOString().startsWith("2027-02")));
});

test("neue Uhrzeit ab einem Termin: frühere bleiben, Ausfälle bleiben weg", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), { frequency: "weekly", until: day("2027-02-02") }, now);
  await db.calendarEvent.delete({ where: { id: (await at(3)).id } });
  await updateFollowing(await at(1), owner, training("2027-01-12T17:00", { title: "Spiel", endsAt: null }), { frequency: "weekly", until: day("2027-02-09") }, now);
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-12T17:00 Spiel", "01-19T17:00 Spiel", "02-02T17:00 Spiel", "02-09T17:00 Spiel"]);
  const events = await list();
  assert.equal(events[0].endsAt?.toISOString(), "2027-01-05T17:30:00.000Z");
  assert.equal(events[1].endsAt, null);

  await updateFollowing(await at(1), owner, training("2027-01-12T00:00", { allDay: true, endsAt: day("2027-01-13") }), { frequency: "weekly", until: day("2027-01-20") }, now);
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-12T00:00 Training", "01-19T00:00 Training"]);
  assert.equal((await list())[2].endsAt?.toISOString(), "2027-01-20T00:00:00.000Z");
});

test("anderer Wochentag oder Rhythmus ab einem Termin", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), { frequency: "weekly", until: day("2027-01-31") }, now);
  await updateFollowing(await at(2), owner, training("2027-01-20T16:00"), { frequency: "weekly", until: day("2027-01-31") }, now);
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-12T16:00 Training", "01-20T16:00 Training", "01-27T16:00 Training"]);
  assert.equal(await extendCalendarSeries(now, { familyId: id }), 0);

  await updateFollowing(await at(0), owner, training("2027-01-05T16:00"), null, now);
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-20T16:00 Training", "01-27T16:00 Training"]);
  assert.equal(await db.calendarSeries.count({ where: { familyId: id } }), 1);
});

test("alle folgenden löschen beendet die Serie, einzeln Geändertes bleibt", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), { frequency: "weekly", until: null }, now);
  await db.calendarEvent.update({ where: { id: (await at(3)).id }, data: { title: "Turnier", seriesId: null } });
  await deleteFollowing(await at(1));
  assert.deepEqual(await show(), ["01-05T16:00 Training", "01-26T16:00 Turnier"]);
  assert.equal(await extendCalendarSeries(new Date("2028-01-01"), { familyId: id }), 0);
  await deleteFollowing(await at(0));
  assert.equal(await db.calendarSeries.count({ where: { familyId: id } }), 0);
});

test("aus einem einzelnen Termin wird eine Serie", { skip }, async () => {
  await createEvents(owner, training("2027-01-05T16:00"), null, now);
  await turnIntoSeries(await at(0), owner, training("2027-01-05T16:00"), { frequency: "daily", until: day("2027-01-07") }, now);
  assert.equal((await show()).length, 3);
});
