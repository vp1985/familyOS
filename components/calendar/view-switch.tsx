"use client";

import Link from "next/link";
import { calendarViewCookie, calendarViews, type CalendarView } from "@/lib/calendar-view";
import { cn } from "@/lib/utils";

export function ViewSwitch({ view, date }: { view: CalendarView; date: string }) {
  return (
    <nav aria-label="Ansicht" className="grid w-full grid-cols-[1fr_1fr_1.4fr_1fr_1fr] gap-1 rounded-2xl bg-white p-1 ring-1 ring-slate-200 sm:w-auto lg:rounded-xl">
      {calendarViews.map(({ key, label }) => (
        <Link
          key={key}
          href={`/app/calendar?view=${key}&date=${date}`}
          prefetch={false}
          aria-current={key === view ? "page" : undefined}
          onClick={() => { document.cookie = `${calendarViewCookie}=${key}; path=/app; max-age=31536000; samesite=lax`; }}
          className={cn("grid min-h-9 place-items-center rounded-xl px-1 text-xs font-semibold whitespace-nowrap transition sm:px-3 lg:min-h-8 lg:rounded-lg", key === view ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
