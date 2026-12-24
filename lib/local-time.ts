/**
 * Zwei Arten von Zeitangaben:
 *  - "Wandzeit" (Aufgabenfälligkeit, Termine, Essensplan): Die UTC-Felder des Date enthalten die Uhrzeit,
 *    die in der Familie an der Wand hängt. Formatiert wird sie deshalb immer mit timeZone "UTC".
 *  - Echte Zeitpunkte (createdAt, Timer, Mediensperren): normale Date-Werte, formatiert mit FAMILY_TIME_ZONE.
 */
export const FAMILY_TIME_ZONE = "Europe/Berlin";

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: FAMILY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Wandelt einen echten Zeitpunkt in Wandzeit um. */
export function toWallTime(instant: Date): Date {
  const parts = Object.fromEntries(partsFormatter.formatToParts(instant).map((part) => [part.type, Number(part.value)]));
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second));
}

/** Wandelt Wandzeit in den echten Zeitpunkt um (inklusive Sommerzeit). */
export function fromWallTime(wall: Date): Date {
  const target = wall.getTime();
  let instant = target;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    instant = target - (toWallTime(new Date(instant)).getTime() - instant);
  }
  return new Date(instant);
}

export function wallNow(now = new Date()): Date {
  return toWallTime(now);
}

/** Heutiges Datum in der Familienzeitzone als YYYY-MM-DD. */
export function todayKey(now = new Date()): string {
  return wallNow(now).toISOString().slice(0, 10);
}

export function startOfWallDay(wall: Date): Date {
  return new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()));
}

export function endOfWallDay(wall: Date): Date {
  return new Date(startOfWallDay(wall).getTime() + 24 * 60 * 60 * 1000 - 1);
}

export function addWallDays(wall: Date, days: number): Date {
  const next = new Date(wall);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Liest einen datetime-local-Wert als Uhrzeit der Familie. */
export function parseLocalDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const wall = new Date(`${value.length === 16 ? `${value}:00` : value}.000Z`);
  return Number.isNaN(wall.getTime()) ? null : fromWallTime(wall);
}

export function toLocalDateTimeInput(instant: Date): string {
  return toWallTime(instant).toISOString().slice(0, 16);
}

/** Fälligkeit ohne "00:00", wenn keine Uhrzeit gesetzt wurde. */
export function formatDue(date: Date | null): string {
  if (!date) return "ohne Datum";
  const hasTime = date.getUTCHours() !== 0 || date.getUTCMinutes() !== 0;
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    ...(hasTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "UTC",
  }).format(date);
}

export function formatInstant(date: Date, options: Intl.DateTimeFormatOptions = { dateStyle: "short", timeStyle: "short" }): string {
  return new Intl.DateTimeFormat("de-DE", { ...options, timeZone: FAMILY_TIME_ZONE }).format(date);
}

export function formatWallDate(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(date);
}
