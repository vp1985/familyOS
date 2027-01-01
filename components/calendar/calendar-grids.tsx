import { Fragment } from "react";
import Link from "next/link";
import { dayTone, schoolStripe } from "@/components/ui/week-nav";
import { MemberIcon } from "@/components/ui/member-icon";
import type { BirthdayOnDay } from "@/lib/birthdays";
import { eventTimeLabel, type CalendarEventLike } from "@/lib/calendar";
import { colorOf } from "@/lib/member-colors";
import { isWeekend, weekNumber } from "@/lib/calendar-view";
import type { SchoolHoliday } from "@/lib/school-holidays";
import { cn } from "@/lib/utils";

type Event = CalendarEventLike & { member: { name: string; icon: string | null; color: string | null } | null };
type Day = { key: string; date: Date; holiday: string | null; school: SchoolHoliday | null; birthdays: BirthdayOnDay[]; events: Event[] };

const weekdays = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."];
const dayHref = (key: string) => `/app/calendar?view=day&date=${key}`;
const countLabel = (count: number) => count === 0 ? "keine Termine" : count === 1 ? "1 Termin" : `${count} Termine`;
const longDate = (date: Date) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);
const dayLabel = ({ date, holiday, school, birthdays, events }: Day) => [longDate(date), holiday, school?.name, ...birthdays.map(({ title }) => `Geburtstag: ${title}`), countLabel(events.length)].filter(Boolean).join(", ");

/** Eine schmale Spalte für die Kalenderwoche, dann die sieben Tage. */
const weekColumns = "grid grid-cols-[1.25rem_repeat(7,minmax(0,1fr))] gap-1";

function WeekLink({ day, className }: { day: Day; className?: string }) {
  const week = weekNumber(day.date);
  return <Link href={`/app/calendar?view=week&date=${day.key}`} prefetch={false} aria-label={`Kalenderwoche ${week}`} className={cn("col-start-1 rounded-md text-center text-xs text-slate-500 tabular-nums hover:bg-slate-200 hover:text-emerald-700", className)}>{week}</Link>;
}

function WeekdayRow({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn(weekColumns, "text-center text-xs font-semibold text-slate-500", className)}>
      <span>KW</span>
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
      <WeekdayRow className="lg:gap-2" />
      <div className={cn(weekColumns, "lg:gap-2")} style={{ "--weeks": weeks } as React.CSSProperties}>
        {days.map((day) => {
          const { key, date, holiday, school, birthdays, events } = day;
          const outside = month !== undefined && date.getUTCMonth() !== month;
          const label = outside || date.getUTCDate() === 1 || (month === undefined && key === days[0].key) ? `${date.getUTCDate()}.${date.getUTCMonth() + 1}.` : date.getUTCDate();
          return (
            <Fragment key={key}>
            {date.getUTCDay() === 1 ? <WeekLink day={day} className="pt-1.5 lg:pt-2" /> : null}
            <section className={cn("relative min-h-14 min-w-0 rounded-xl border p-1 lg:min-h-[calc((100dvh-18.5rem)/var(--weeks))] lg:p-1.5", dayTone(date, holiday), school && schoolStripe, outside && "opacity-50", key === todayKey && "border-emerald-400 opacity-100 ring-1 ring-emerald-400")}>
              <Link href={dayHref(key)} prefetch={false} aria-label={dayLabel(day)} className={cn("block rounded-md text-center text-sm font-semibold text-slate-950 after:absolute after:inset-0 hover:text-emerald-700 lg:px-1 lg:text-left lg:text-sm lg:after:hidden", typeof label === "string" && "text-xs leading-5", key === todayKey && "text-emerald-700")}>{label}</Link>
              {holiday ? <p title={holiday} className="hidden truncate px-1 text-xs font-semibold text-rose-800 lg:block">{holiday}</p> : null}
              {school && (school.from === key || date.getUTCDay() === 1) ? <p title={school.name} className="hidden truncate px-1 text-xs font-semibold text-sky-800 lg:block">{school.name}</p> : null}
              {birthdays.map(({ id, title }) => <p key={id} title={title} className="hidden truncate px-1 text-xs font-semibold text-fuchsia-900 lg:block">🎂 {title}</p>)}
              <div aria-hidden="true" className="mt-1.5 flex items-center justify-center gap-0.5 lg:hidden">
                {birthdays.length > 0 ? <span className="text-xs leading-none">🎂</span> : null}
                {events.slice(0, 3).map((event) => <span key={event.id} className={cn("size-1.5 rounded-full", colorOf(event.member).dot)} />)}
              </div>
              <div className="mt-1 hidden gap-1 lg:grid">
                {events.slice(0, visible).map((event) => (
                  <Link key={event.id} href={`${dayHref(key)}&event=${event.id}`} prefetch={false} title={`${eventTimeLabel(event, date)} ${event.title} · ${event.member?.name ?? "Familie"}`} className={cn("truncate rounded-md px-1.5 py-0.5 text-xs", colorOf(event.member).chip)}>
                    {event.allDay ? null : <span className="mr-1 font-semibold">{eventTimeLabel(event, date).split("–")[0]}</span>}{event.member?.icon ? <><MemberIcon icon={event.member.icon} className="h-[1.2em] w-[1.05em] align-[-0.25em]" /> </> : null}{event.title}
                  </Link>
                ))}
                {events.length > visible ? <Link href={dayHref(key)} prefetch={false} className="px-1.5 text-xs font-semibold text-slate-600 hover:underline">+{events.length - visible} weitere</Link> : null}
              </div>
            </section>
            </Fragment>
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
            <div className={cn(weekColumns, "mt-1")}>
              {monthDays.map((day, index) => {
                const { key, date, holiday, school, birthdays, events } = day;
                return (
                <Fragment key={key}>
                {index === 0 || date.getUTCDay() === 1 ? <WeekLink day={day} className="pt-1" /> : null}
                <Link
                  href={dayHref(key)}
                  prefetch={false}
                  aria-label={dayLabel(day)}
                  title={[holiday, school?.name, ...birthdays.map(({ title }) => `Geburtstag: ${title}`), ...events.map((event) => event.title)].filter(Boolean).join(", ") || undefined}
                  style={index === 0 ? { gridColumnStart: ((date.getUTCDay() + 6) % 7) + 2 } : undefined}
                  className={cn("relative grid h-10 justify-center rounded-lg border border-transparent pt-1 text-xs text-slate-800 hover:ring-2 hover:ring-emerald-300 lg:h-8 lg:pt-1", dayTone(date, holiday), school && "shadow-[inset_0_3px_0_var(--color-sky-500)]", events.length === 0 && !holiday && !isWeekend(date) && "border-transparent", (events.length > 0 || birthdays.length > 0) && "border-slate-400 font-bold text-slate-950", key === todayKey && "ring-2 ring-emerald-500")}
                >
                  {date.getUTCDate()}
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 flex items-center justify-center gap-0.5">
                    {birthdays.length > 0 ? <span className="text-[0.625rem] leading-none">🎂</span> : null}
                    {[...new Set(events.map((event) => colorOf(event.member).dot))].slice(0, 4).map((dot) => <span key={dot} className={cn("size-1.5 rounded-full", dot)} />)}
                  </span>
                </Link>
                </Fragment>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
