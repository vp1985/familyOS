import assert from "node:assert/strict";
import test from "node:test";
import { parsePayoutInput } from "../lib/work-account";
import { groupWorkedMs, summarizeDurations } from "../lib/task-time-statistics";
import { generateTaskOccurrences, isInvalidInput, parseTaskTemplateInput } from "../lib/tasks";
import { parseTimeMarkSession, readTimeMarkExport, timeMarkPeriod } from "../lib/timemark-format";

function parse(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ title: "Rasen", familyMemberId: "mia", startsAt: "2026-05-11", ...fields })) form.set(key, value);
  return parseTaskTemplateInput(form);
}

test("genau ein Lohnmodell ist erlaubt", () => {
  const hourly = parse({ payMode: "HOURLY_RATE", hourlyRateEuro: "6,50", timerWarningMinutes: "60" });
  assert.ok(!isInvalidInput(hourly));
  assert.deepEqual([hourly.payMode, hourly.hourlyRateCents, hourly.fixedAmountCents, hourly.timerWarningMinutes], ["HOURLY_RATE", 650, null, 60]);
  const invalidFields: Array<Record<string, string>> = [
    { payMode: "HOURLY_RATE", hourlyRateEuro: "6", fixedAmountEuro: "5" },
    { payMode: "FIXED_AMOUNT" },
    { payMode: "FIXED_AMOUNT", fixedAmountEuro: "abc" },
    { payMode: "FIXED_AMOUNT", fixedAmountEuro: "5", moneyRewardEuro: "2" },
    { payMode: "NONE", expectedChildDurationMinutes: "-3" },
  ];
  for (const fields of invalidFields) assert.ok(isInvalidInput(parse(fields)), JSON.stringify(fields));
});

test("Termine übernehmen Lohn und Zeitangaben als eigenen Stand", () => {
  const pay = { payMode: "FIXED_AMOUNT" as const, fixedAmountCents: 500, hourlyRateCents: null, expectedChildDurationMinutes: 30, timerWarningMinutes: 60, unpaidTimeRequiresApproval: false };
  const [occurrence] = generateTaskOccurrences({ taskTemplateId: "t", title: "Rasen", familyMemberIds: ["mia"], recurrenceType: "once", weekdays: [], startsAt: new Date("2026-05-11T00:00:00.000Z"), pay });
  for (const [key, value] of Object.entries(pay)) assert.equal(occurrence[key as keyof typeof occurrence], value);
});

test("Dauerstatistik nutzt den Median und fasst Etappen zusammen", () => {
  const minute = 60_000;
  assert.deepEqual(summarizeDurations([10 * minute, 31 * minute, 120 * minute]), { count: 3, medianMinutes: 31, minMinutes: 10, maxMinutes: 120, suggestedMinutes: 35 });
  assert.equal(summarizeDurations([0]), null);
  assert.deepEqual([...groupWorkedMs([{ childId: "a", taskOccurrenceId: "1", workedMs: 5 }, { childId: "a", taskOccurrenceId: "1", workedMs: 7 }, { childId: "b", taskOccurrenceId: "1", workedMs: 9 }])], [["a", [12]], ["b", [9]]]);
});

test("Bar wird nur in 10-Euro-Schritten ausgezahlt, überwiesen auf den Cent", () => {
  assert.deepEqual(parsePayoutInput({ amount: "20", method: "CASH" }), { amountCents: 2000, method: "CASH", note: null });
  assert.deepEqual(parsePayoutInput({ amount: "12,34", method: "TRANSFER" }), { amountCents: 1234, method: "TRANSFER", note: null });
  assert.deepEqual(parsePayoutInput({ amount: "12,34", method: "CASH" }), { error: "payout-cash-step" });
  for (const amount of ["0", "-5", ""]) assert.deepEqual(parsePayoutInput({ amount, method: "CASH" }), { error: "payout-invalid" });
});

const timeMarkSession = {
  id: "s1", name: "Rasen", config: { kind: "STOPWATCH" }, laps: [], amountCents: 500,
  state: { kind: "STOPWATCH", status: "COMPLETED", elapsedMs: 1_800_000 },
  createdAt: "2026-03-10T09:00:00.000Z", updatedAt: "2026-03-10T10:00:00.000Z",
};

test("TimeMark-Sitzungen müssen abgeschlossen und plausibel sein", () => {
  const parsed = parseTimeMarkSession(timeMarkSession);
  assert.ok(parsed && !("amountCents" in parsed));
  assert.equal(timeMarkPeriod(parsed).endedAt.toISOString(), "2026-03-10T10:00:00.000Z");
  const state = (change: object) => ({ state: { ...timeMarkSession.state, ...change } });
  for (const change of [state({ status: "CANCELLED" }), state({ status: "RUNNING" }), state({ kind: "CHESS" }), state({ elapsedMs: 999 }), state({ elapsedMs: 86_400_001 }), { updatedAt: "2026-03-10T08:00:00.000Z" }, { updatedAt: "2099-03-10T09:00:00Z" }, { createdAt: "gestern" }, { id: "" }]) {
    assert.equal(parseTimeMarkSession({ ...timeMarkSession, ...change }), null, JSON.stringify(change));
  }
});

test("Ein von selbst abgelaufener TimeMark-Countdown endet nach seiner Dauer, nicht beim alten Zeitstempel", () => {
  const countdown = { ...timeMarkSession, updatedAt: timeMarkSession.createdAt, state: { kind: "COUNTDOWN", status: "COMPLETED", durationMs: 600_000, elapsedMs: 600_000 } };
  const parsed = parseTimeMarkSession(countdown);
  assert.ok(parsed);
  assert.equal(timeMarkPeriod(parsed).endedAt.toISOString(), "2026-03-10T09:10:00.000Z");
  assert.equal(parseTimeMarkSession(countdown, new Date("2026-03-10T09:05:00.000Z")), null);
});

test("Der TimeMark-Export wird als Liste, einzelne Sitzung oder ganze Datei gelesen", () => {
  const other = { ...timeMarkSession, id: "s2", createdAt: "2026-03-10T09:30:00.000Z" };
  const running = { ...timeMarkSession, id: "s3", state: { kind: "STOPWATCH", status: "RUNNING", elapsedMs: 0, runningSince: 1 } };
  const list = readTimeMarkExport(JSON.stringify([timeMarkSession, other, running, timeMarkSession]));
  assert.deepEqual([list?.sessions.map((session) => session.id), list?.skipped], [["s2", "s1"], 1]);
  assert.equal(readTimeMarkExport(JSON.stringify(timeMarkSession))?.sessions.length, 1);
  assert.equal(readTimeMarkExport(JSON.stringify({ counters: [], events: [], timerSessions: [other] }))?.sessions.length, 1);
  for (const text of ["", "hallo", "null", "7", "{}", "<html>"]) assert.equal(readTimeMarkExport(text), null, text);
});
