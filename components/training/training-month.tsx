"use client";

import { Fragment, useRef, useState } from "react";
import { Hint, Panel } from "@/components/ui/page";
import { dayTone, schoolStripe } from "@/components/ui/week-nav";
import { weekNumber } from "@/lib/calendar-view";
import type { SchoolHoliday } from "@/lib/school-holidays";
import { dayVolume, describeEntry, describeSets, describeVolume, formatTrainingTime, setCount, type TrainingDay } from "@/lib/training-calendar";
import { cn } from "@/lib/utils";

type Day = { key: string; date: Date; holiday: string | null; school: SchoolHoliday | null };

const columns = "grid grid-cols-[1.25rem_repeat(7,minmax(0,1fr))] gap-1 lg:gap-2";
const longDate = (date: Date) => new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date);

export function TrainingMonth({ dates, days, todayKey }: { dates: Day[]; days: Record<string, TrainingDay>; todayKey: string }) {
  const trained = dates.filter(({ key }) => days[key]);
  const [selected, setSelected] = useState(trained.at(-1)?.key ?? null);
  const details = useRef<HTMLDivElement>(null);
  const day = dates.find(({ key }) => key === selected);

  function open(key: string) {
    setSelected(key);
    // Am Handy steht der Tag unter dem Monat. Erst nach dem Zeichnen ist klar, wie hoch er wird.
    requestAnimationFrame(() => details.current?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
      <div className="grid gap-1 lg:gap-2">
        <div aria-hidden="true" className={cn(columns, "text-center text-xs font-semibold text-slate-500")}>
          <span>KW</span>
          {["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."].map((label) => <span key={label}>{label}</span>)}
        </div>
        <div className={columns}>
          {dates.map(({ key, date, holiday, school }, index) => {
            const training = days[key];
            const sets = training ? dayVolume(training).sets : 0;
            const label = [longDate(date), holiday, school?.name, training ? "trainiert" : "kein Training", sets ? setCount(sets) : null].filter(Boolean).join(", ");
            const className = cn("flex min-h-14 min-w-0 flex-col items-center rounded-xl border p-1 text-sm font-semibold lg:min-h-20", dayTone(date, holiday), school && schoolStripe, key === todayKey && "border-emerald-400 ring-1 ring-emerald-400");
            return (
              <Fragment key={key}>
                {index === 0 || date.getUTCDay() === 1 ? <span aria-hidden="true" className="col-start-1 pt-1.5 text-center text-xs text-slate-500 tabular-nums">{weekNumber(date)}</span> : null}
                {training ? (
                  <button type="button" aria-label={label} aria-pressed={key === selected} title={holiday ?? school?.name} onClick={() => open(key)} style={{ gridColumnStart: ((date.getUTCDay() + 6) % 7) + 2 }} className={cn(className, "cursor-pointer border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800", key === selected && "ring-2 ring-slate-950 ring-offset-1")}>
                    {date.getUTCDate()}
                    <span className="text-xs whitespace-nowrap lg:mt-1 lg:text-sm">✓{sets ? ` ${sets}` : ""}</span>
                    {sets ? <span className="hidden text-xs font-normal lg:block">{sets === 1 ? "Satz" : "Sätze"}</span> : null}
                  </button>
                ) : (
                  <div role="img" aria-label={label} title={holiday ?? school?.name} style={{ gridColumnStart: ((date.getUTCDay() + 6) % 7) + 2 }} className={cn(className, "text-slate-600", key > todayKey && "opacity-50")}>{date.getUTCDate()}</div>
                )}
              </Fragment>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">✓ trainiert, daneben die Anzahl der Sätze</p>
      </div>
      <div ref={details} className="scroll-mb-28 scroll-mt-4" aria-live="polite">
        {day && days[day.key] ? <DayDetails date={day.date} day={days[day.key]} /> : <Hint>In diesem Monat gibt es noch kein Training.</Hint>}
      </div>
    </div>
  );
}

function DayDetails({ date, day }: { date: Date; day: TrainingDay }) {
  const volume = describeVolume(day);
  return (
    <Panel title={longDate(date)}>
      {volume ? <p className="text-sm text-slate-600">Zusammen {volume}</p> : null}
      {day.workouts.map((workout) => (
        <section key={workout.id} className="min-w-0 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm lg:rounded-xl">
          <h4 className="flex flex-wrap justify-between gap-x-3 font-semibold text-slate-950"><span className="min-w-0 break-words">{workout.name}</span><span className="font-normal text-slate-600">{formatTrainingTime(workout.durationSec)}</span></h4>
          <ul className="mt-1.5 divide-y divide-slate-200">
            {workout.exercises.map((exercise, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span className="min-w-0 break-words">{exercise.name}</span><span className="ml-auto text-right font-semibold text-slate-950">{describeSets(exercise.sets)}</span></li>
            ))}
          </ul>
        </section>
      ))}
      {day.entries.length > 0 ? (
        <section className="min-w-0 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm lg:rounded-xl">
          <h4 className="font-semibold text-slate-950">Von Hand eingetragen</h4>
          <ul className="mt-1.5 divide-y divide-slate-200">
            {day.entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span className="min-w-0 break-words">{entry.name}</span><span className="ml-auto text-right font-semibold text-slate-950">{describeEntry(entry)}</span></li>
            ))}
          </ul>
        </section>
      ) : null}
    </Panel>
  );
}
