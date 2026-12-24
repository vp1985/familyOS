import Link from "next/link";
import { Button } from "@/components/ui/button";
import { addWallDays, formatWallDate } from "@/lib/local-time";

export function WeekNav({ path, week }: { path: string; week: { start: Date; end: Date } }) {
  const href = (days: number) => `${path}?week=${addWallDays(week.start, days).toISOString().slice(0, 10)}`;
  return (
    <nav aria-label="Woche wählen" className="flex flex-wrap items-center gap-2">
      <Button asChild size="sm" variant="secondary"><Link href={href(-7)} aria-label="Vorherige Woche">←</Link></Button>
      <Button asChild size="sm" variant="secondary"><Link href={path}>Heute</Link></Button>
      <Button asChild size="sm" variant="secondary"><Link href={href(7)} aria-label="Nächste Woche">→</Link></Button>
      <span className="text-sm font-semibold text-slate-700">{formatWallDate(week.start)} – {formatWallDate(addWallDays(week.end, -1))}</span>
    </nav>
  );
}

export function WeekGrid({ days, todayKey, renderDay }: {
  days: Array<{ key: string; label: string }>;
  todayKey: string;
  renderDay: (index: number) => React.ReactNode;
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-7 lg:gap-2">
      {days.map((day, index) => (
        <section key={day.key} className={`min-w-0 rounded-3xl border bg-white p-3 shadow-sm lg:min-h-72 lg:rounded-2xl lg:p-2 ${day.key === todayKey ? "border-emerald-400 ring-1 ring-emerald-400" : "border-slate-200"}`}>
          <h3 className="px-1 text-sm font-semibold text-slate-950">{day.label}{day.key === todayKey ? <span className="ml-1 text-emerald-700">heute</span> : null}</h3>
          <div className="mt-2 grid gap-1.5">{renderDay(index)}</div>
        </section>
      ))}
    </div>
  );
}
