import Link from "next/link";
import { dayTone } from "@/components/ui/week-nav";
import { eventTimeLabel, type CalendarEventLike } from "@/lib/calendar";
import { cn } from "@/lib/utils";

type Day = { key: string; date: Date; events: CalendarEventLike[] };

const weekdays = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."];
const dayHref = (key: string) => `/app/calendar?view=day&date=${key}`;
const countLabel = (count: number) => count === 0 ? "keine Termine" : count === 1 ? "1 Termin" : `${count} Termine`;
const longDate = (date: Date) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);

function WeekdayRow() {
  return (
    <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 lg:gap-2">
      {weekdays.map((day) => <span key={day}>{day}</span>)}
    </div>
  );
}

/** Monat und vier Wochen. Am Handy zeigen Punkte, wo etwas liegt; ein Tipp öffnet den Tag. */
export function MonthGrid({ days, todayKey, month }: { days: Day[]; todayKey: string; month?: number }) {
  const weeks = days.length / 7;
  const visible = weeks <= 4 ? 5 : 3;
  return (
    <div className="grid gap-1 lg:gap-2">
      <WeekdayRow />
      <div className="grid grid-cols-7 gap-1 lg:gap-2" style={{ "--weeks": weeks } as React.CSSProperties}>
        {days.map(({ key, date, events }) => {
          const outside = month !== undefined && date.getUTCMonth() !== month;
          const label = outside || date.getUTCDate() === 1 || (month === undefined && key === days[0].key) ? `${date.getUTCDate()}.${date.getUTCMonth() + 1}.` : date.getUTCDate();
          return (
            <section key={key} className={cn("relative min-h-14 min-w-0 rounded-xl border p-1 lg:min-h-[calc((100dvh-16rem)/var(--weeks))] lg:p-1.5", dayTone(date), outside && "opacity-50", key === todayKey && "border-emerald-400 opacity-100 ring-1 ring-emerald-400")}>
              <Link href={dayHref(key)} prefetch={false} aria-label={`${longDate(date)}, ${countLabel(events.length)}`} className={cn("block rounded-md text-center text-sm font-semibold text-slate-950 after:absolute after:inset-0 hover:text-emerald-700 lg:px-1 lg:text-left lg:text-sm lg:after:hidden", typeof label === "string" && "text-xs leading-5", key === todayKey && "text-emerald-700")}>{label}</Link>
              <div aria-hidden="true" className="mt-1.5 flex justify-center gap-0.5 lg:hidden">
                {events.slice(0, 3).map((event) => <span key={event.id} className="size-1.5 rounded-full bg-emerald-600" />)}
              </div>
              <div className="mt-1 hidden gap-1 lg:grid">
                {events.slice(0, visible).map((event) => (
                  <Link key={event.id} href={`${dayHref(key)}&event=${event.id}`} prefetch={false} title={`${eventTimeLabel(event, date)} ${event.title}`} className="truncate rounded-md bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-950 hover:bg-emerald-200">
                    {event.allDay ? null : <span className="mr-1 font-semibold">{eventTimeLabel(event, date).split("–")[0]}</span>}{event.title}
                  </Link>
                ))}
                {events.length > visible ? <Link href={dayHref(key)} prefetch={false} className="px-1.5 text-xs font-semibold text-slate-600 hover:underline">+{events.length - visible} weitere</Link> : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function YearGrid({ days, todayKey }: { days: Day[]; todayKey: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, month) => {
        const monthDays = days.filter((day) => day.date.getUTCMonth() === month);
        const [first] = monthDays;
        return (
          <section key={month} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="mb-2 px-1 text-sm font-semibold">
              <Link href={`/app/calendar?view=month&date=${first.key}`} prefetch={false} className="text-slate-950 hover:text-emerald-700">{new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "UTC" }).format(first.date)}</Link>
            </h3>
            <WeekdayRow />
            <div className="mt-1 grid grid-cols-7 gap-1">
              {monthDays.map(({ key, date, events }, index) => (
                <Link
                  key={key}
                  href={dayHref(key)}
                  prefetch={false}
                  aria-label={`${longDate(date)}, ${countLabel(events.length)}`}
                  title={events.length > 0 ? events.map((event) => event.title).join(", ") : undefined}
                  style={index === 0 ? { gridColumnStart: ((date.getUTCDay() + 6) % 7) + 1 } : undefined}
                  className={cn("relative grid h-9 place-items-center rounded-lg text-xs text-slate-800 hover:ring-2 hover:ring-emerald-300 lg:h-8", dayTone(date), events.length > 0 && "bg-emerald-200 font-bold text-emerald-950", key === todayKey && "ring-2 ring-emerald-500")}
                >
                  {date.getUTCDate()}
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
