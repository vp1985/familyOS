import { addWallDays, startOfWallDay } from "@/lib/local-time";
import { getSchoolHoliday } from "@/lib/school-holidays";

/**
 * Gesetzliche Feiertage je Bundesland, berechnet statt importiert: Sie stimmen für jedes Jahr und brauchen kein Internet.
 * Tage, die nur in einzelnen Gemeinden frei sind (z. B. Mariä Himmelfahrt in Bayern), und einmalige Gedenktage fehlen.
 */
export const holidayStates = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen", MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland", SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
} as const;
export type HolidayState = keyof typeof holidayStates;

export function parseHolidayState(value: unknown): HolidayState | null {
  return typeof value === "string" && Object.hasOwn(holidayStates, value) ? value as HolidayState : null;
}

/** Ostersonntag nach dem gregorianischen Kalender (Verfahren von Meeus/Jones/Butcher). */
export function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return new Date(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}

type Rule = { name: string; states?: HolidayState[] };
const fixed: Record<string, Rule> = {
  "01-01": { name: "Neujahr" },
  "01-06": { name: "Heilige Drei Könige", states: ["BW", "BY", "ST"] },
  "03-08": { name: "Internationaler Frauentag", states: ["BE", "MV"] },
  "05-01": { name: "Tag der Arbeit" },
  "08-15": { name: "Mariä Himmelfahrt", states: ["SL"] },
  "09-20": { name: "Weltkindertag", states: ["TH"] },
  "10-03": { name: "Tag der Deutschen Einheit" },
  "10-31": { name: "Reformationstag", states: ["BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH"] },
  "11-01": { name: "Allerheiligen", states: ["BW", "BY", "NW", "RP", "SL"] },
  "12-25": { name: "1. Weihnachtstag" },
  "12-26": { name: "2. Weihnachtstag" },
};
/** Abstand zum Ostersonntag in Tagen. */
const movable: Record<number, Rule> = {
  [-2]: { name: "Karfreitag" },
  0: { name: "Ostersonntag", states: ["BB"] },
  1: { name: "Ostermontag" },
  39: { name: "Christi Himmelfahrt" },
  49: { name: "Pfingstsonntag", states: ["BB"] },
  50: { name: "Pfingstmontag" },
  60: { name: "Fronleichnam", states: ["BW", "BY", "HE", "NW", "RP", "SL"] },
};

/** Name des Feiertags an diesem Wandtag. Ohne gewähltes Bundesland gibt es keine. */
export function getHoliday(stateValue: string | null | undefined, date: Date): string | null {
  const state = parseHolidayState(stateValue);
  if (!state) return null;
  const day = startOfWallDay(date);
  const applies = (rule?: Rule) => rule && (!rule.states || rule.states.includes(state)) ? [rule.name] : [];
  const names = [
    ...applies(movable[Math.round((day.getTime() - easterSunday(day.getUTCFullYear()).getTime()) / 86_400_000)]),
    ...applies(fixed[day.toISOString().slice(5, 10)]),
  ];
  // Buß- und Bettag: Mittwoch vor dem 23. November.
  if (state === "SN" && day.getUTCMonth() === 10 && day.getUTCDay() === 3 && day.getUTCDate() >= 16 && day.getUTCDate() <= 22) names.push("Buß- und Bettag");
  return names.join(" / ") || null;
}

export function withHolidays<T extends { date: Date }>(days: T[], state: string | null) {
  return days.map((day) => ({ ...day, holiday: getHoliday(state, day.date), school: getSchoolHoliday(state, day.date) }));
}

/** Tage, an denen Aufgabenserien mit Ferienpause aussetzen. */
export const isHolidayBreak = (state: string | null | undefined, date: Date) => getHoliday(state, date) !== null || getSchoolHoliday(state, date) !== null;

/** Für Startseite und Tafel: heute und morgen, weil morgen die Läden zu sind. */
export function getNextHolidays(state: string | null, now: Date) {
  return { today: getHoliday(state, now), tomorrow: getHoliday(state, addWallDays(startOfWallDay(now), 1)) };
}
