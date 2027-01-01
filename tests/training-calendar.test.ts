import assert from "node:assert/strict";
import test from "node:test";
import { dayVolume, describeEntry, describeSets, describeVolume, formatTrainingTime, groupTrainingDays, selectTrainingMonth } from "../lib/training-calendar";

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const set = (reps: number | null, weightKg: number | null = null, durationSec: number | null = null) => ({ reps, weightKg, durationSec });

test("gleiche Sätze hintereinander stehen zusammen", () => {
  assert.equal(describeSets([set(10, 40), set(10, 40), set(8, 42.5), set(10, 40)]), "2 × 10 · 40 kg, 1 × 8 · 42,5 kg, 1 × 10 · 40 kg");
  assert.equal(describeSets([set(12, 0), set(12)]), "2 × 12");
  assert.equal(describeSets([set(null, null, 45), set(null, null, 45)]), "2 × 45 Sek.");
  assert.equal(describeSets([set(null)]), "1 Satz");
});

test("Tage zählen nach Berliner Zeit, Wiederholungen nur aus Trainings", () => {
  const workout = (id: string, startedAt: string) => ({ id, name: id, startedAt, durationSec: 1800, exercises: [{ name: "x", sets: [set(10), set(8), set(null, null, 30)] }] });
  const entry = { id: "e", name: "Liegestütze", at: "2027-01-31T11:00:00.000Z", sets: 3, reps: 15, durationSec: null };
  const days = groupTrainingDays(
    [workout("spaet", "2027-01-31T22:30:00.000Z"), workout("frueh", "2027-01-31T08:00:00.000Z"), workout("februar", "2027-01-31T23:30:00.000Z"), workout("neujahr", "2026-12-31T23:30:00.000Z"), workout("dezember", "2026-12-31T22:30:00.000Z")],
    [entry], day("2027-01-01"), day("2027-02-01"),
  );
  assert.deepEqual(Object.fromEntries(Object.entries(days).map(([key, value]) => [key, value.workouts.map(({ id }) => id)])), { "2027-01-01": ["neujahr"], "2027-01-31": ["frueh", "spaet"] });
  assert.deepEqual(dayVolume(days["2027-01-31"]), { sets: 9, reps: 36 });
  assert.equal(describeVolume(days["2027-01-01"]), "3 Sätze · 18 Wiederholungen");
  assert.equal(describeEntry(entry), "3 Sätze · 15 Wiederholungen");
  assert.equal(describeEntry({ ...entry, sets: null, reps: null, durationSec: 600 }), "10 Min.");
});

test("Dauer", () => {
  assert.deepEqual([0, 29, 600, 3600, 5400].map(formatTrainingTime), ["unter 1 Min.", "unter 1 Min.", "10 Min.", "1 Std.", "1 Std. 30 Min."]);
});

test("nur vollständige Monate des letzten Jahres", () => {
  const now = new Date("2027-01-15T12:00:00.000Z");
  const month = (value?: string, at = now) => {
    const { start, previous, next } = selectTrainingMonth(value, at);
    return [start.toISOString().slice(0, 7), previous, next];
  };
  assert.deepEqual(month(), ["2027-01", "2026-12", null]);
  assert.deepEqual(month("2026-02"), ["2026-02", null, "2026-03"]);
  for (const wrong of ["2026-01", "2027-02", "2026-13", "x", "2026-02-01"]) assert.deepEqual(month(wrong), ["2027-01", "2026-12", null], wrong);
  assert.deepEqual(month("2026-01", new Date("2027-01-01T12:00:00.000Z")), ["2026-01", null, "2026-02"]);
});
