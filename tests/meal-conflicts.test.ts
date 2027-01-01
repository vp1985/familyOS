import assert from "node:assert/strict";
import test from "node:test";
import { findCookConflicts, parseMealTimes } from "@/lib/meal-conflicts";

const times = { breakfastTime: "07:00", lunchTime: "12:30", dinnerTime: "18:00" };
const at = (value: string) => new Date(`${value}:00.000Z`);
const dinner = { plannedDate: at("2027-01-11T00:00"), mealKind: "DINNER", cookMemberId: "alex" };
const event = (startsAt: string, endsAt: string | null, extra: { familyMemberId?: string | null; allDay?: boolean } = {}) => ({ familyMemberId: "alex", allDay: false, startsAt: at(startsAt), endsAt: endsAt ? at(endsAt) : null, ...extra });
const hits = (...args: Parameters<typeof event>) => findCookConflicts(dinner, [event(...args)], times).length === 1;

test("Termine in der Kochstunde oder beim Essen zählen", () => {
  assert.equal(hits("2027-01-11T17:30", "2027-01-11T19:00"), true);
  assert.equal(hits("2027-01-11T10:00", "2027-01-11T17:01"), true);
  assert.equal(hits("2027-01-11T10:00", "2027-01-11T17:00"), false, "endet genau vor dem Kochen");
  assert.equal(hits("2027-01-11T18:30", "2027-01-11T20:00"), false, "beginnt nach dem Essen");
});

test("Termine ohne Ende zählen eine Stunde", () => {
  assert.equal(hits("2027-01-11T16:30", null), true);
  assert.equal(hits("2027-01-11T16:00", null), false);
});

test("ganztägige und mehrtägige Termine gelten an jedem Tag davon", () => {
  assert.equal(hits("2027-01-11T00:00", null, { allDay: true }), true);
  assert.equal(hits("2027-01-09T00:00", "2027-01-12T00:00", { allDay: true }), true);
  assert.equal(hits("2027-01-09T00:00", "2027-01-11T00:00", { allDay: true }), false, "endete am Vortag");
  assert.equal(hits("2027-01-10T08:00", "2027-01-12T08:00"), true);
});

test("nur Termine der kochenden Person warnen", () => {
  const slot = ["2027-01-11T17:30", "2027-01-11T19:00"] as const;
  assert.equal(hits(...slot, { familyMemberId: "mia" }), false);
  assert.equal(hits(...slot, { familyMemberId: null }), false);
  assert.equal(findCookConflicts({ ...dinner, cookMemberId: null }, [event(...slot)], times).length, 0);
  assert.equal(findCookConflicts({ ...dinner, mealKind: "UNSPECIFIED" }, [event(...slot)], times).length, 0);
  assert.equal(findCookConflicts({ ...dinner, mealKind: "LUNCH" }, [event(...slot)], times).length, 0);
});

test("Essenszeiten müssen gültig und in der Reihenfolge des Tages sein", () => {
  assert.deepEqual(parseMealTimes(times), times);
  assert.equal(parseMealTimes({ ...times, dinnerTime: "25:00" }), null);
  assert.equal(parseMealTimes({ ...times, lunchTime: "" }), null);
  assert.equal(parseMealTimes({ ...times, breakfastTime: "13:00" }), null);
  assert.equal(parseMealTimes({ ...times, breakfastTime: null }), null);
});
