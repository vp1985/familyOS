import assert from "node:assert/strict";
import test from "node:test";
import { parsePayoutInput } from "../lib/work-account";
import { groupWorkedMs, summarizeDurations } from "../lib/task-time-statistics";
import { generateTaskOccurrences, isInvalidInput, parseTaskTemplateInput } from "../lib/tasks";
import { parseTimeMarkSession, TIME_MARK_IMPORT_ENABLED } from "../lib/timemark-import";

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

test("TimeMark-Sitzungen müssen abgeschlossen und plausibel sein, der Import ist aus", () => {
  assert.equal(TIME_MARK_IMPORT_ENABLED, false);
  const session = { schemaVersion: 1, sessionId: "s", ownerExternalUserId: "u", kind: "STOPWATCH", status: "COMPLETED", startedAt: "2026-03-10T10:00:00+01:00", endedAt: "2026-03-10T11:00:00+01:00", workedDurationMs: 3_600_000, timeline: [], amountCents: 500 };
  const parsed = parseTimeMarkSession(session);
  assert.equal(parsed?.startedAt.toISOString(), "2026-03-10T09:00:00.000Z");
  assert.ok(parsed && !("amountCents" in parsed));
  for (const change of [{ status: "CANCELLED" }, { status: "RUNNING" }, { schemaVersion: 2 }, { workedDurationMs: 3_600_001 }, { workedDurationMs: -1 }, { endedAt: "2026-03-10T09:00:00+01:00" }, { endedAt: "2099-03-10T09:00:00Z" }, { startedAt: "gestern" }]) {
    assert.equal(parseTimeMarkSession({ ...session, ...change }), null, JSON.stringify(change));
  }
});
