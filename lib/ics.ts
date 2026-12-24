import { fromWallTime, toWallTime } from "@/lib/local-time";

/** Liest iCal-Feeds. Alle Zeiten kommen als Wandzeit der Familie zurück (siehe lib/local-time.ts). */

export type ImportedCalendarEvent = {
  externalEventId: string;
  title: string;
  description: string;
  location: string;
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
};

type IcsProperty = { value: string; params: Record<string, string> };
type IcsEvent = { props: Record<string, IcsProperty>; exdates: IcsProperty[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const MAX_STEPS = 5000;

function unfoldLines(ics: string) {
  return ics.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescapeText(value = "") {
  return value.replace(/\\([nN,;\\])/g, (_, char: string) => (char === "n" || char === "N" ? "\n" : char)).trim();
}

function splitProperty(line: string): { name: string; property: IcsProperty } | null {
  // Der Doppelpunkt vor dem Wert darf nicht in Anführungszeichen stehen (z. B. TZID="GMT+01:00").
  const match = line.match(/^([A-Za-z0-9-]+)((?:;[^=;:]+=(?:"[^"]*"|[^;:]*))*):([\s\S]*)$/);
  if (!match) return null;
  const params: Record<string, string> = {};
  for (const param of match[2].match(/;[^=;:]+=(?:"[^"]*"|[^;:]*)/g) ?? []) {
    const separator = param.indexOf("=");
    params[param.slice(1, separator).toUpperCase()] = param.slice(separator + 1).replace(/^"|"$/g, "");
  }
  return { name: match[1].toUpperCase(), property: { value: match[3].trim(), params } };
}

/** Wandzeit in einer fremden Zeitzone → echter Zeitpunkt; unbekannte Zonen gelten als Familienzeit. */
function zonedToInstant(wall: Date, timeZone: string): Date {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    let instant = wall.getTime();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]));
      const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
      instant = wall.getTime() - (shown - instant);
    }
    return new Date(instant);
  } catch {
    return fromWallTime(wall);
  }
}

function parseDate(property: IcsProperty): { date: Date; allDay: boolean } | null {
  const day = property.value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (day) return { date: new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))), allDay: true };

  const match = property.value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!match) return null;
  const wall = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6])));
  if (match[7]) return { date: toWallTime(wall), allDay: false };
  return { date: property.params.TZID ? toWallTime(zonedToInstant(wall, property.params.TZID)) : wall, allDay: false };
}

function parseDuration(value: string | undefined): number | null {
  const match = value?.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return null;
  const [weeks, days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return ((weeks * 7 + days) * 24 * 60 * 60 + hours * 3600 + minutes * 60 + seconds) * 1000;
}

function readEvents(ics: string): IcsEvent[] {
  const events: IcsEvent[] = [];
  const stack: string[] = [];
  let current: IcsEvent | null = null;

  for (const line of unfoldLines(ics)) {
    const parsed = splitProperty(line);
    if (!parsed) continue;
    const { name, property } = parsed;
    if (name === "BEGIN") {
      stack.push(property.value);
      if (property.value === "VEVENT") current = { props: {}, exdates: [] };
      continue;
    }
    if (name === "END") {
      stack.pop();
      if (property.value === "VEVENT" && current) {
        events.push(current);
        current = null;
      }
      continue;
    }
    // Unterblöcke wie VALARM haben eigene DESCRIPTION-Felder.
    if (!current || stack.at(-1) !== "VEVENT") continue;
    if (name === "EXDATE") current.exdates.push(property);
    else current.props[name] = property;
  }
  return events;
}

function monthDays(year: number, month: number, byDay: string[], byMonthDay: number[], fallbackDay: number) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (byDay.length > 0) {
    return byDay.flatMap((rule) => {
      const match = rule.match(/^([+-]?\d+)?([A-Z]{2})$/);
      if (!match) return [];
      const matching = Array.from({ length: lastDay }, (_, index) => index + 1)
        .filter((day) => WEEKDAYS[new Date(Date.UTC(year, month, day)).getUTCDay()] === match[2]);
      if (!match[1]) return matching;
      const position = Number(match[1]);
      const day = position > 0 ? matching[position - 1] : matching[matching.length + position];
      return day ? [day] : [];
    }).sort((a, b) => a - b);
  }
  return (byMonthDay.length > 0 ? byMonthDay.map((day) => (day < 0 ? lastDay + day + 1 : day)) : [fallbackDay])
    .filter((day) => day >= 1 && day <= lastDay)
    .sort((a, b) => a - b);
}

function* recurrenceStarts(start: Date, rule: Record<string, string>): Generator<Date> {
  const interval = Math.max(1, Number(rule.INTERVAL ?? 1) || 1);
  const byDay = rule.BYDAY?.split(",").filter(Boolean) ?? [];
  const byMonthDay = rule.BYMONTHDAY?.split(",").map(Number).filter(Boolean) ?? [];
  const byMonth = rule.BYMONTH?.split(",").map(Number).filter(Boolean) ?? [];
  const timeOfDay = start.getTime() % DAY_MS;
  const startDay = start.getTime() - timeOfDay;

  for (let step = 0; step < MAX_STEPS; step += 1) {
    if (rule.FREQ === "DAILY") {
      const date = new Date(start.getTime() + step * interval * DAY_MS);
      if (byDay.length > 0 && !byDay.includes(WEEKDAYS[date.getUTCDay()])) continue;
      yield date;
    } else if (rule.FREQ === "WEEKLY") {
      const monday = startDay - ((start.getUTCDay() + 6) % 7) * DAY_MS + step * interval * 7 * DAY_MS;
      const days = (byDay.length > 0 ? byDay : [WEEKDAYS[start.getUTCDay()]]).map((day) => (WEEKDAYS.indexOf(day) + 6) % 7).sort((a, b) => a - b);
      for (const day of days) yield new Date(monday + day * DAY_MS + timeOfDay);
    } else if (rule.FREQ === "MONTHLY" || rule.FREQ === "YEARLY") {
      const yearly = rule.FREQ === "YEARLY";
      const months = yearly ? (byMonth.length > 0 ? byMonth.map((month) => month - 1) : [start.getUTCMonth()]) : [start.getUTCMonth() + step * interval];
      for (const month of months) {
        const first = new Date(Date.UTC(start.getUTCFullYear() + (yearly ? step * interval : 0), month, 1));
        if (!yearly && byMonth.length > 0 && !byMonth.includes(first.getUTCMonth() + 1)) continue;
        for (const day of monthDays(first.getUTCFullYear(), first.getUTCMonth(), byDay, byMonthDay, start.getUTCDate())) {
          yield new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day) + timeOfDay);
        }
      }
    } else {
      yield start;
      return;
    }
  }
}

export function parseIcsCalendarEvents(ics: string, now = new Date()): ImportedCalendarEvent[] {
  const events = readEvents(ics);
  // Serien werden nur in einem überschaubaren Zeitraum ausgerollt.
  const from = now.getTime() - 60 * DAY_MS;
  const until = now.getTime() + 400 * DAY_MS;
  const overriddenStarts = new Set(events.flatMap((event) => {
    const recurrenceId = event.props["RECURRENCE-ID"] && parseDate(event.props["RECURRENCE-ID"]);
    return recurrenceId ? [`${event.props.UID?.value}|${recurrenceId.date.getTime()}`] : [];
  }));

  return events.flatMap((event) => {
    const start = event.props.DTSTART && parseDate(event.props.DTSTART);
    if (!start || event.props.STATUS?.value === "CANCELLED") return [];
    const end = event.props.DTEND && parseDate(event.props.DTEND);
    const duration = end ? end.date.getTime() - start.date.getTime() : parseDuration(event.props.DURATION?.value);
    const uid = event.props.UID?.value || `${event.props.DTSTART.value}-${event.props.SUMMARY?.value || "event"}`;
    const base = {
      title: unescapeText(event.props.SUMMARY?.value) || "Ohne Titel",
      description: unescapeText(event.props.DESCRIPTION?.value),
      location: unescapeText(event.props.LOCATION?.value),
      allDay: start.allDay,
    };
    const build = (startsAt: Date, externalEventId: string): ImportedCalendarEvent => ({
      externalEventId,
      ...base,
      startsAt,
      endsAt: duration !== null && duration > 0 ? new Date(startsAt.getTime() + duration) : null,
    });

    const recurrenceId = event.props["RECURRENCE-ID"] && parseDate(event.props["RECURRENCE-ID"]);
    if (recurrenceId) return [build(start.date, `${uid}#${recurrenceId.date.toISOString()}`)];
    if (!event.props.RRULE) return [build(start.date, uid)];

    const rule = Object.fromEntries(event.props.RRULE.value.split(";").map((part) => part.split("=")));
    const limit = rule.UNTIL ? parseDate({ value: rule.UNTIL, params: {} }) : null;
    const lastStart = limit ? limit.date.getTime() + (limit.allDay ? DAY_MS - 1 : 0) : Infinity;
    const maxCount = Number(rule.COUNT) || Infinity;
    const excluded = new Set(event.exdates.flatMap((property) =>
      property.value.split(",").map((value) => parseDate({ value, params: property.params })?.date.getTime())));

    const result: ImportedCalendarEvent[] = [];
    let count = 0;
    for (const date of recurrenceStarts(start.date, rule)) {
      const time = date.getTime();
      if (time < start.date.getTime()) continue;
      count += 1;
      if (count > maxCount || time > lastStart || time > until) break;
      if (time < from || excluded.has(time) || overriddenStarts.has(`${uid}|${time}`)) continue;
      result.push(build(date, `${uid}#${date.toISOString()}`));
    }
    return result;
  });
}
