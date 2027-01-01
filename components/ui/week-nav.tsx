import Link from "next/link";
import { Button } from "@/components/ui/button";
import { isWeekend, weekNumber } from "@/lib/calendar-view";
import type { SchoolHoliday } from "@/lib/school-holidays";
import { cn } from "@/lib/utils";
import { addWallDays, formatWallDate } from "@/lib/local-time";

export function WeekNav({ path, week }: { path: string; week: { start: Date; end: Date } }) {
  const href = (days: number) => `${path}?week=${addWallDays(week.start, days).toISOString().slice(0, 10)}`;
  return (
    <nav aria-label="Woche wählen" className="flex flex-wrap items-center gap-2">
      <Button asChild size="sm" variant="secondary"><Link href={href(-7)} aria-label="Vorherige Woche">←</Link></Button>
      <Button asChild size="sm" variant="secondary"><Link href={path}>Heute</Link></Button>
      <Button asChild size="sm" variant="secondary"><Link href={href(7)} aria-label="Nächste Woche">→</Link></Button>
      <span className="text-sm font-semibold text-slate-700">KW {weekNumber(week.start)} · {formatWallDate(week.start)} – {formatWallDate(addWallDays(week.end, -1))}</span>
    </nav>
  );
}

/** Feiertage und Wochenenden sind überall gleich eingefärbt. Schulferien kommen als Streifen dazu, weil sie sich damit überschneiden. */
export const dayTone = (date: Date, holiday?: string | null) => holiday ? "border-rose-200 bg-rose-50" : isWeekend(date) ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white";

export const schoolStripe = "shadow-[inset_0_4px_0_var(--color-sky-500)]";

export function WeekGrid({ days, todayKey, dayClassName, renderDay }: {
  days: Array<{ key: string; label: string; date: Date; holiday: string | null; school: SchoolHoliday | null }>;
  todayKey: string;
  dayClassName?: string;
  renderDay: (index: number) => React.ReactNode;
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-7 lg:gap-2">
      {days.map((day, index) => (
        <section key={day.key} className={cn("min-w-0 rounded-3xl border p-3 shadow-sm lg:min-h-72 lg:rounded-2xl lg:p-2", dayTone(day.date, day.holiday), day.school && schoolStripe, day.key === todayKey && "border-emerald-400 ring-1 ring-emerald-400", dayClassName)}>
          <h3 className="px-1 text-sm font-semibold text-slate-950">{day.label}{day.key === todayKey ? <span className="ml-1 text-emerald-700">heute</span> : null}</h3>
          {day.holiday ? <p className="px-1 text-xs font-semibold break-words text-rose-800">{day.holiday}</p> : null}
          {day.school ? <p className="px-1 text-xs font-semibold break-words text-sky-800">{day.school.name}</p> : null}
          <div className="mt-2 grid gap-1.5">{renderDay(index)}</div>
        </section>
      ))}
    </div>
  );
}
