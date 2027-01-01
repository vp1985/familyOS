import assert from "node:assert/strict";
import test from "node:test";
import { getHoliday } from "../lib/holidays";
import { getSchoolHoliday, getSchoolHolidayNotice, schoolHolidays } from "../lib/school-holidays";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const list = schoolHolidays.NI!;

test("die Ferien haben die amtlichen Tageszahlen", () => {
  // Die Ferienordnung zählt Montag bis Samstag ohne Feiertage.
  const count = ({ from, to }: { from: string; to: string }) => {
    let days = 0;
    for (let date = day(from); date <= day(to); date = new Date(date.getTime() + 86_400_000)) if (date.getUTCDay() !== 0 && !getHoliday("NI", date)) days += 1;
    return days;
  };
  const official: Record<string, number> = {
    "2026-07-02": 36, "2026-10-12": 12, "2026-12-23": 13, "2027-02-01": 2, "2027-03-22": 10, "2027-05-07": 1, "2027-05-18": 1,
    "2027-07-08": 36, "2027-10-16": 13, "2027-12-23": 13, "2028-01-31": 2, "2028-04-10": 10, "2028-05-26": 1, "2028-06-06": 1,
    "2028-07-20": 36, "2028-10-02": 1, "2028-10-23": 11, "2028-12-27": 9, "2029-02-01": 2, "2029-03-19": 12, "2029-05-11": 1, "2029-05-22": 1,
    "2029-07-19": 36, "2029-10-04": 2, "2029-10-22": 10, "2029-12-21": 11, "2030-01-31": 2, "2030-04-08": 12, "2030-05-31": 1, "2030-06-11": 1, "2030-07-11": 36,
  };
  assert.deepEqual(Object.fromEntries(list.map((entry) => [entry.from, count(entry)])), official);
});

test("die Ferien sind sortiert, überschneiden sich nicht und folgen den Feiertagen", () => {
  list.forEach((entry, index) => {
    assert.ok(entry.from <= entry.to && (index === 0 || list[index - 1].to < entry.from), entry.from);
    const before = (days: number) => getHoliday("NI", new Date(day(entry.from).getTime() - days * 86_400_000));
    if (entry.name.endsWith("Himmelfahrt")) assert.equal(before(1), "Christi Himmelfahrt");
    if (entry.name.endsWith("Pfingsten")) assert.equal(before(1), "Pfingstmontag");
  });
});

test("erster und letzter Tag gehören dazu, andere Länder haben noch keine", () => {
  assert.deepEqual(["2027-03-21", "2027-03-22", "2027-04-03", "2027-04-04"].map((key) => getSchoolHoliday("NI", day(key))?.name ?? null), [null, "Osterferien", "Osterferien", null]);
  for (const state of ["BY", null, undefined, "constructor"]) assert.equal(getSchoolHoliday(state, day("2027-03-22")), null);
});

test("der Hinweis nennt laufende oder bald beginnende Ferien", () => {
  const notice = (key: string) => getSchoolHolidayNotice("NI", day(key));
  assert.deepEqual(notice("2027-01-01"), { title: "Weihnachtsferien", detail: "bis Samstag, 9. Januar" });
  assert.deepEqual(notice("2027-01-09"), { title: "Weihnachtsferien", detail: "letzter Tag" });
  assert.equal(notice("2027-01-10"), null);
  assert.deepEqual(notice("2027-06-24"), { title: "Sommerferien", detail: "ab Donnerstag, 8. Juli" });
  assert.deepEqual(notice("2027-05-06"), { title: "Ferientag nach Himmelfahrt", detail: "am Freitag, 7. Mai" });
  assert.deepEqual(notice("2027-05-07"), { title: "Ferientag nach Himmelfahrt", detail: "nur heute" });
  assert.equal(getSchoolHolidayNotice(null, day("2027-01-01")), null);
});
