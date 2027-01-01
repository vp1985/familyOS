import Link from "next/link";
import { dayTone, schoolStripe } from "@/components/ui/week-nav";
import { weekNumber } from "@/lib/calendar-view";
import type { getMealPlannerPageData } from "@/lib/meal-planner";
import { colorOf } from "@/lib/member-colors";
import { cn } from "@/lib/utils";

type Day = Awaited<ReturnType<typeof getMealPlannerPageData>>["days"][number];

/** Vier Wochen Essen: am PC als Raster, am Handy untereinander. Ein Tipp öffnet die Woche. */
export function MealWeeks({ days, todayKey }: { days: Day[]; todayKey: string }) {
  const weeks = Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  return (
    <div className="grid gap-4 lg:gap-2">
      {weeks.map((week) => (
        <section key={week[0].key} className="grid gap-1.5 lg:grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] lg:gap-2">
          <h2 className="text-sm font-semibold text-slate-600 lg:pt-2 lg:text-xs">KW {weekNumber(week[0].date)}</h2>
          {week.map((day) => (
            <Link key={day.key} href={`/app/meals?view=week&week=${day.key}`} prefetch={false} className={cn("block min-w-0 rounded-xl border p-2 text-sm hover:ring-2 hover:ring-emerald-300 lg:min-h-32", dayTone(day.date, day.holiday), day.school && schoolStripe, day.key === todayKey && "border-emerald-400 ring-1 ring-emerald-400")}>
              <span className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <strong className={cn("text-slate-950", day.key === todayKey && "text-emerald-700")}>{day.label}</strong>
                {day.holiday ? <span className="font-semibold text-rose-800">{day.holiday}</span> : null}
                {day.school && (day.school.from === day.key || day.date.getUTCDay() === 1) ? <span className="font-semibold text-sky-800">{day.school.name}</span> : null}
                {day.birthdays.map(({ id, title }) => <span key={id} className="font-semibold text-fuchsia-900">🎂 {title}</span>)}
              </span>
              {day.plans.length === 0 ? <span className="mt-1 block text-xs text-slate-500">nichts geplant</span> : day.plans.map((plan) => (
                <span key={plan.id} className="mt-1 block font-medium break-words text-slate-950">
                  {plan.dishName}
                  {plan.cook ? <span className="block text-xs font-normal text-slate-600">{plan.cook.name} kocht</span> : null}
                  {plan.conflicts.length > 0 ? <span className="block text-xs font-semibold text-amber-900">⚠ Termin beim Kochen</span> : null}
                </span>
              ))}
              {day.events.length > 0 ? (
                <span className="mt-1.5 flex items-center gap-1 text-xs text-slate-600">
                  {[...new Set(day.events.map((event) => colorOf(event.member).dot))].slice(0, 4).map((dot) => <span key={dot} aria-hidden="true" className={cn("size-1.5 rounded-full", dot)} />)}
                  {day.events.length === 1 ? "1 Termin" : `${day.events.length} Termine`}
                </span>
              ) : null}
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}
