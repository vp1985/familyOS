import assert from "node:assert/strict";
import test from "node:test";
import { parseIcsCalendarEvents } from "../lib/ics";

const now = new Date("2026-05-01T00:00:00.000Z");
const feed = (...lines: string[]) => ["BEGIN:VCALENDAR", "BEGIN:VEVENT", ...lines, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const starts = (ics: string) => parseIcsCalendarEvents(ics, now).map((event) => event.startsAt.toISOString().slice(0, 16));

test("Zeitzonen werden in Familienzeit umgerechnet", () => {
  assert.deepEqual(starts(feed("UID:a", "SUMMARY:A", "DTSTART;TZID=Europe/Berlin:20260511T080000")), ["2026-05-11T08:00"]);
  assert.deepEqual(starts(feed("UID:b", "SUMMARY:B", "DTSTART;TZID=America/New_York:20260511T080000")), ["2026-05-11T14:00"]);
  assert.deepEqual(starts(feed("UID:c", "SUMMARY:C", "DTSTART:20260511T073000Z")), ["2026-05-11T09:30"]);
});

test("wöchentliche Serien mit Wochentagen, Anzahl und Ausnahme", () => {
  assert.deepEqual(
    starts(feed("UID:s", "SUMMARY:Training", "DTSTART;TZID=Europe/Berlin:20260504T170000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5", "EXDATE;TZID=Europe/Berlin:20260506T170000")),
    ["2026-05-04T17:00", "2026-05-11T17:00", "2026-05-13T17:00", "2026-05-18T17:00"],
  );
});

test("Serien behalten über die Zeitumstellung ihre Uhrzeit", () => {
  const october = parseIcsCalendarEvents(
    feed("UID:d", "SUMMARY:Chor", "DTSTART;TZID=Europe/Berlin:20261019T180000", "RRULE:FREQ=WEEKLY;UNTIL=20261102T235959Z"),
    new Date("2026-10-10T00:00:00.000Z"),
  );
  assert.deepEqual(october.map((event) => event.startsAt.toISOString().slice(11, 16)), ["18:00", "18:00", "18:00"]);
});
