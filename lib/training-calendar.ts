import { getViewPeriod, parseCalendarDate } from "@/lib/calendar-view";
import { addWallDays, startOfWallDay, toWallTime } from "@/lib/local-time";

/** Trainingskalender: reine Berechnung ohne Datenbank und Abruf. Gerechnet wird wie in VeraVital, damit beide dasselbe zeigen. */
export type DoneSet = { reps: number | null; weightKg: number | null; durationSec: number | null };
export type TrainingWorkout = { id: string; name: string; startedAt: string; durationSec: number; exercises: Array<{ name: string; sets: DoneSet[] }> };
export type TrainingEntry = { id: string; name: string; at: string; sets: number | null; reps: number | null; durationSec: number | null };
export type TrainingDay = { workouts: TrainingWorkout[]; entries: TrainingEntry[] };

/** So weit reicht VeraVital höchstens zurück. */
const MAX_DAYS = 366;

const dayKey = (instant: string) => toWallTime(new Date(instant)).toISOString().slice(0, 10);

/** Gewählter Monat als Wandzeit. Ungültige, zukünftige und nicht mehr vollständige Monate ergeben den aktuellen. */
export function selectTrainingMonth(value: string | undefined, now: Date) {
  const current = getViewPeriod("month", now).start;
  const oldest = addWallDays(startOfWallDay(now), 1 - MAX_DAYS);
  const available = (start: Date) => start <= current && (start >= oldest || start.getTime() === current.getTime());
  const wanted = parseCalendarDate(`${value}-01`);
  const start = wanted && available(wanted) ? wanted : current;
  const end = getViewPeriod("month", start).end;
  const previous = getViewPeriod("month", addWallDays(start, -1)).start;
  const key = (date: Date) => date.toISOString().slice(0, 7);
  return { start, end, previous: available(previous) ? key(previous) : null, next: available(end) ? key(end) : null };
}

/** Trainings und Einträge nach Tagen. Was außerhalb des Zeitraums liegt, fällt weg. */
export function groupTrainingDays(workouts: TrainingWorkout[], entries: TrainingEntry[], start: Date, end: Date): Record<string, TrainingDay> {
  const days: Record<string, TrainingDay> = {};
  const [from, to] = [start, end].map((date) => date.toISOString().slice(0, 10));
  const dayOf = (instant: string) => {
    const key = dayKey(instant);
    return key >= from && key < to ? days[key] ??= { workouts: [], entries: [] } : null;
  };
  for (const workout of [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) dayOf(workout.startedAt)?.workouts.push(workout);
  for (const entry of entries) dayOf(entry.at)?.entries.push(entry);
  return days;
}

/** Wiederholungen nur aus Trainings: Bei Einträgen von Hand ist offen, ob sie je Satz gemeint sind. */
export function dayVolume({ workouts, entries }: TrainingDay) {
  const done = workouts.flatMap((workout) => workout.exercises.flatMap(({ sets }) => sets));
  return {
    sets: done.length + entries.reduce((sum, entry) => sum + (entry.sets ?? 0), 0),
    reps: done.reduce((sum, set) => sum + (set.reps ?? 0), 0),
  };
}

export const setCount = (sets: number) => sets === 1 ? "1 Satz" : `${sets} Sätze`;
const repCount = (reps: number) => reps === 1 ? "1 Wiederholung" : `${reps} Wiederholungen`;

/** Gleiche Sätze hintereinander zusammengefasst, etwa „2 × 10 · 40 kg, 1 × 8 · 40 kg“. */
export function describeSets(sets: DoneSet[]) {
  const parts: Array<{ text: string; count: number }> = [];
  for (const { reps, weightKg, durationSec } of sets) {
    const amount = reps !== null ? String(reps) : durationSec !== null ? `${durationSec} Sek.` : null;
    const weight = weightKg ? `${weightKg.toLocaleString("de-DE", { maximumFractionDigits: 2 })} kg` : null;
    const text = [amount, weight].filter(Boolean).join(" · ");
    const last = parts.at(-1);
    if (last?.text === text) last.count += 1;
    else parts.push({ text, count: 1 });
  }
  return parts.map(({ text, count }) => text ? `${count} × ${text}` : setCount(count)).join(", ");
}

export function formatTrainingTime(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "unter 1 Min.";
  const hours = Math.floor(minutes / 60);
  return [hours ? `${hours} Std.` : "", minutes % 60 ? `${minutes % 60} Min.` : ""].filter(Boolean).join(" ");
}

export function describeEntry({ sets, reps, durationSec }: TrainingEntry) {
  return [sets ? setCount(sets) : "", reps ? repCount(reps) : "", durationSec ? formatTrainingTime(durationSec) : ""].filter(Boolean).join(" · ");
}

export function describeVolume(day: TrainingDay) {
  const { sets, reps } = dayVolume(day);
  return [sets ? setCount(sets) : "", reps ? repCount(reps) : ""].filter(Boolean).join(" · ");
}
