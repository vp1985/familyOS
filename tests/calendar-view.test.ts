import assert from "node:assert/strict";
import test from "node:test";
import { hideEventsOf, parseHiddenPeople, calendarViews, formatViewTitle, getViewPeriod, getVisibleRange, isWeekend, parseCalendarDate, parseCalendarView, shiftView, weekNumber } from "@/lib/calendar-view";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const keys = ({ start, end }: { start: Date; end: Date }) => [start, end].map((date) => date.toISOString().slice(0, 10));

test("jede Ansicht zeigt ihren Zeitraum", () => {
  const date = day("2026-12-31");
  assert.deepEqual(keys(getViewPeriod("year", date)), ["2026-01-01", "2027-01-01"]);
  assert.deepEqual(keys(getViewPeriod("month", date)), ["2026-12-01", "2027-01-01"]);
  assert.deepEqual(keys(getViewPeriod("fourweeks", date)), ["2026-12-28", "2027-01-25"]);
  assert.deepEqual(keys(getViewPeriod("week", date)), ["2026-12-28", "2027-01-04"]);
  assert.deepEqual(keys(getViewPeriod("day", date)), ["2026-12-31", "2027-01-01"]);
});

test("der Monat wird auf ganze Wochen aufgefüllt", () => {
  assert.deepEqual(keys(getVisibleRange("month", day("2026-12-31"))), ["2026-11-30", "2027-01-04"]);
  // Februar 2027 beginnt am Montag und endet am Sonntag.
  assert.deepEqual(keys(getVisibleRange("month", day("2027-02-10"))), ["2027-02-01", "2027-03-01"]);
});

test("vor und zurück schließen lückenlos an", () => {
  for (const { key } of calendarViews) {
    const next = shiftView(key, day("2026-01-31"), 1);
    assert.deepEqual(getViewPeriod(key, next).start, getViewPeriod(key, day("2026-01-31")).end, key);
    assert.deepEqual(shiftView(key, next, -1), getViewPeriod(key, day("2026-01-31")).start, key);
  }
});

test("ungültige Angaben werden verworfen", () => {
  assert.equal(parseCalendarView("jahr"), null);
  assert.equal(parseCalendarView(undefined), null);
  assert.equal(parseCalendarDate("2026-02-31"), null);
  assert.equal(parseCalendarDate("morgen"), null);
  assert.deepEqual(parseCalendarDate("2028-02-29"), day("2028-02-29"));
});

test("Wochenende und Titel", () => {
  assert.deepEqual(["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"].map((key) => isWeekend(day(key))), [false, true, true, false]);
  assert.equal(formatViewTitle("month", day("2027-03-05")), "März 2027");
  assert.equal(formatViewTitle("day", day("2026-12-31")), "Donnerstag, 31. Dezember 2026 · KW 53");
  assert.equal(formatViewTitle("week", day("2027-01-06")), "KW 1 · 04.01.2027 – 10.01.2027");
});

test("Kalenderwochen folgen ISO 8601, auch am Jahreswechsel", () => {
  const expected = { "2024-12-29": 52, "2024-12-30": 1, "2025-12-29": 1, "2026-01-01": 1, "2026-12-31": 53, "2027-01-03": 53, "2027-01-04": 1, "2027-12-31": 52, "2028-01-02": 52, "2028-01-03": 1, "2028-02-29": 9 };
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((key) => [key, weekNumber(day(key))])), expected);
});

test("ausgeblendet wird nur, wer sich auch wieder einblenden lässt", () => {
  assert.deepEqual(parseHiddenPeople("mika.family.fremd", ["mika", "lina"]), ["family", "mika"]);
  for (const value of [undefined, "", "fremd"]) assert.deepEqual(parseHiddenPeople(value, ["mika"]), []);
});

test("Termine ausgeblendeter Personen fehlen, ein direkt geöffneter bleibt", () => {
  const event = (id: string, familyMemberId: string | null) => ({ id, familyMemberId });
  const days = [{ key: "a", events: [event("1", "mika"), event("2", null), event("3", "lina"), event("4", "archiviert")] }, { key: "b", events: [event("5", "mika")] }];
  const shown = (...args: [string[], string?]) => hideEventsOf(days, ...args).map(({ events, hiddenCount }) => [events.map(({ id }) => id).join(""), hiddenCount]);
  assert.deepEqual(shown([]), [["1234", 0], ["5", 0]]);
  assert.deepEqual(shown(["mika", "family"]), [["34", 2], ["", 1]]);
  assert.deepEqual(shown(["mika"], "5"), [["234", 1], ["5", 0]]);
});
