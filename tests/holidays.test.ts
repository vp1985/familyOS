import assert from "node:assert/strict";
import test from "node:test";
import { easterSunday, getHoliday, getNextHolidays, holidayStates, parseHolidayState } from "../lib/holidays";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const yearOf = (state: string, year: number) => Array.from({ length: 366 }, (_, index) => new Date(Date.UTC(year, 0, 1 + index)))
  .filter((date) => date.getUTCFullYear() === year)
  .flatMap((date) => { const name = getHoliday(state, date); return name ? [`${date.toISOString().slice(5, 10)} ${name}`] : []; });

test("Ostern stimmt auch an den Rändern", () => {
  for (const key of ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2035-03-25", "2038-04-25"]) assert.deepEqual(easterSunday(Number(key.slice(0, 4))), day(key));
});

test("Niedersachsen 2027 hat genau diese zehn Feiertage", () => {
  assert.deepEqual(yearOf("NI", 2027), [
    "01-01 Neujahr", "03-26 Karfreitag", "03-29 Ostermontag", "05-01 Tag der Arbeit", "05-06 Christi Himmelfahrt", "05-17 Pfingstmontag",
    "10-03 Tag der Deutschen Einheit", "10-31 Reformationstag", "12-25 1. Weihnachtstag", "12-26 2. Weihnachtstag",
  ]);
});

test("jedes Bundesland hat seine eigenen Tage", () => {
  const counts = Object.fromEntries(Object.keys(holidayStates).map((state) => [state, yearOf(state, 2027).length]));
  assert.deepEqual(counts, { BW: 12, BY: 12, BE: 10, BB: 12, HB: 10, HH: 10, HE: 10, MV: 11, NI: 10, NW: 11, RP: 11, SL: 12, SN: 11, ST: 11, SH: 10, TH: 11 });
  assert.equal(getHoliday("SN", day("2027-11-17")), "Buß- und Bettag");
  assert.equal(getHoliday("SN", day("2028-11-22")), "Buß- und Bettag");
});

test("zwei Feiertage am selben Tag stehen beide da", () => {
  assert.equal(getHoliday("NI", day("2008-05-01")), "Christi Himmelfahrt / Tag der Arbeit");
});

test("ohne gültiges Bundesland gibt es keine Feiertage", () => {
  assert.equal(getHoliday(null, day("2027-01-01")), null);
  assert.equal(getHoliday("toString", day("2027-01-01")), null);
  assert.equal(parseHolidayState("NI"), "NI");
  for (const value of ["", "ni", "XX", null, "constructor"]) assert.equal(parseHolidayState(value), null);
  assert.deepEqual(getNextHolidays("NI", new Date("2027-12-24T21:00:00.000Z")), { today: null, tomorrow: "1. Weihnachtstag" });
});
