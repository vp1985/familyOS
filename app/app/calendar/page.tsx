import { cookies } from "next/headers";
import Link from "next/link";
import { createCalendarEventAction, createCalendarSourceAction, deleteCalendarEventAction, deleteCalendarSourceAction, deleteFollowingCalendarEventsAction, syncCalendarSourceAction, updateCalendarEventAction } from "@/app/app/calendar/actions";
import { MonthGrid, YearGrid } from "@/components/calendar/calendar-grids";
import { BirthdaysDrawer } from "@/components/calendar/birthdays-drawer";
import { PeopleFilter } from "@/components/calendar/people-filter";
import { ViewSwitch } from "@/components/calendar/view-switch";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { Hint, PageHeader } from "@/components/ui/page";
import { dayTone, PeriodNav, schoolStripe, WeekGrid } from "@/components/ui/week-nav";
import { MemberName } from "@/components/ui/member-icon";
import { eventTimeLabel, formatTime, getCalendarPageData } from "@/lib/calendar";
import { calendarFrequencies, frequencyLabel } from "@/lib/calendar-recurrence";
import { calendarHiddenCookie, calendarViewCookie, calendarViews, formatViewTitle, getViewPeriod, hideEventsOf, parseCalendarView, parseHiddenPeople, shiftView, wholeFamilyKey } from "@/lib/calendar-view";
import { addWallDays, formatInstant } from "@/lib/local-time";
import { colorOf } from "@/lib/member-colors";

type CalendarData = Awaited<ReturnType<typeof getCalendarPageData>>;
type CalendarEvent = CalendarData["days"][number]["events"][number];

const hiddenLabel = (count: number) => count === 1 ? "1 Termin ausgeblendet" : `${count} Termine ausgeblendet`;
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

function EventForm({ members, event, date, action }: { members: CalendarData["members"]; event?: CalendarEvent; date: string; action: (formData: FormData) => Promise<void> }) {
  const timed = event && !event.allDay;
  const lastDay = event?.endsAt ? (event.allDay ? addWallDays(event.endsAt, -1) : event.endsAt) : null;
  return (
    <form action={action} className="group/form grid gap-4">
      {event?.series ? (
        <fieldset className="grid gap-2 rounded-2xl bg-slate-100 p-3 text-sm text-slate-800">
          <legend className="sr-only">Was soll geändert werden?</legend>
          <label className="flex min-h-9 items-center gap-2"><input type="radio" name="scope" value="single" defaultChecked className="size-4 accent-emerald-600" />Nur diesen Termin ändern</label>
          <label className="flex min-h-9 items-center gap-2"><input type="radio" name="scope" value="following" className="size-4 accent-emerald-600" />Diesen und alle folgenden ändern</label>
        </fieldset>
      ) : null}
      <FormField label="Titel" name="title" defaultValue={event?.title} placeholder="z. B. Fußballtraining" minLength={2} required />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Datum" name="date" type="date" defaultValue={event ? dateKey(event.startsAt) : date} required />
        <FormField label="Uhrzeit" name="time" type="time" defaultValue={timed ? formatTime(event.startsAt) : ""} hint="Leer = ganztägig" />
        <FormField label="Bis Datum (optional)" name="endDate" type="date" defaultValue={lastDay ? dateKey(lastDay) : ""} />
        <FormField label="Bis Uhrzeit (optional)" name="endTime" type="time" defaultValue={timed && event.endsAt ? formatTime(event.endsAt) : ""} />
      </div>
      <div className={`grid-cols-2 gap-3 ${event?.series ? "hidden group-has-[[value=following]:checked]/form:grid" : "grid"}`}>
        <SelectField label="Wiederholen" name="frequency" defaultValue={event?.series?.frequency ?? ""}>
          <option value="">Nie</option>
          {calendarFrequencies.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </SelectField>
        <div className="group-has-[[name=frequency]>[value='']:checked]/form:hidden">
          <FormField label="Letzter Tag (optional)" name="until" type="date" defaultValue={event?.series?.until ? dateKey(event.series.until) : ""} hint="Leer = ohne Ende" />
        </div>
      </div>
      <MemberSelect members={members} emptyLabel="Ganze Familie" defaultValue={event?.familyMemberId ?? ""} />
      <FormField label="Ort (optional)" name="location" defaultValue={event?.location ?? ""} />
      <TextareaField label="Notiz (optional)" name="description" defaultValue={event?.description ?? ""} />
      <Button type="submit">Termin speichern</Button>
    </form>
  );
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string; week?: string; event?: string }> }) {
  const params = await searchParams;
  // Links auf einen bestimmten Termin zeigen die Woche, sonst gilt die zuletzt gewählte Ansicht.
  const cookieStore = await cookies();
  const view = parseCalendarView(params.view) ?? (params.event ? null : parseCalendarView(cookieStore.get(calendarViewCookie)?.value)) ?? "week";
  const { context, members, sources, birthdays, peopleWithoutBirthday, date, days: allDays, todayKey } = await getCalendarPageData(view, params.date ?? params.week);
  const { canManage } = context;
  const hidden = parseHiddenPeople(cookieStore.get(calendarHiddenCookie)?.value, members.map((member) => member.id));
  const days = hideEventsOf(allDays, hidden, params.event);
  const period = getViewPeriod(view, date);
  const showsToday = todayKey >= dateKey(period.start) && todayKey < dateKey(period.end);
  const defaultDate = showsToday ? todayKey : dateKey(date);
  const href = (target: string) => `/app/calendar?view=${view}&date=${target}`;

  const renderEvent = (event: CalendarEvent, day: Date) => (
    <article key={event.id} className={`min-w-0 rounded-xl border-l-4 px-2.5 py-2 text-sm ${colorOf(event.member).card} ${params.event === event.id ? "ring-2 ring-emerald-400" : ""}`}>
      <p className="text-xs font-semibold text-slate-700">{eventTimeLabel(event, day)}</p>
      <p className="font-semibold break-words text-slate-950">{event.title}</p>
      <p className="text-xs break-words text-slate-700">{event.member ? <MemberName member={event.member} fallback="" /> : "Familie"}{event.location ? ` · ${event.location}` : ""}</p>
      {event.description ? <p className={`mt-1 text-xs break-words whitespace-pre-line text-slate-700 ${view === "day" ? "" : "line-clamp-4"}`}>{event.description}</p> : null}
      {event.series ? <p className="mt-1 text-xs text-slate-700">🔁 {frequencyLabel(event.series.frequency)}</p> : null}
      {event.source ? <p className="mt-1 text-xs text-slate-700">aus {event.source.name}</p> : null}
      {canManage && event.planningEvent ? <Link href={`/app/planning/${event.planningEvent.id}`} className="mt-1 block text-xs font-semibold text-emerald-700 hover:underline">Zugehörige Planung öffnen</Link> : null}
      {canManage && !event.sourceId && !event.planningEvent ? (
        <Drawer label="Bearbeiten" title="Termin bearbeiten" variant="ghost" size="sm" className="-ml-2 min-h-7 px-2">
          <EventForm members={members} event={event} date={defaultDate} action={updateCalendarEventAction.bind(null, event.id)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={deleteCalendarEventAction.bind(null, event.id)}><ConfirmButton question={event.series ? `„${event.title}“ nur an diesem Tag löschen?` : `„${event.title}“ löschen?`}>{event.series ? "Nur diesen löschen" : "Termin löschen"}</ConfirmButton></form>
            {event.series ? <form action={deleteFollowingCalendarEventsAction.bind(null, event.id)}><ConfirmButton question={`„${event.title}“ ab diesem Tag löschen?`}>Diesen und alle folgenden löschen</ConfirmButton></form> : null}
          </div>
        </Drawer>
      ) : null}
    </article>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender"
        actions={canManage ? (
          <>
            <Drawer label="Termin eintragen" title="Termin eintragen"><EventForm members={members} date={defaultDate} action={createCalendarEventAction} /></Drawer>
            <BirthdaysDrawer birthdays={birthdays} people={peopleWithoutBirthday} />
            <Drawer label="Kalender verbinden" title="Externe Kalender" variant="secondary">
              <div className="grid gap-5">
                <form action={createCalendarSourceAction} className="grid gap-4">
                  <FormField label="Name" name="name" placeholder="z. B. Schulkalender" minLength={2} required />
                  <FormField label="Privater iCal-Link" name="url" type="url" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" hint="In Google Kalender unter Einstellungen → „Privatadresse im iCal-Format“." required />
                  <MemberSelect members={members} emptyLabel="Ganze Familie" />
                  <Button type="submit">Verbinden und importieren</Button>
                </form>
                {sources.length === 0 ? <Hint>Noch kein externer Kalender verbunden.</Hint> : null}
                {sources.map((source) => (
                  <div key={source.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                    <p className="font-semibold">{source.name}</p>
                    <p className="text-xs text-slate-500">{source.member?.name ?? "Familie"} · {source.lastSyncedAt ? `zuletzt geladen ${formatInstant(source.lastSyncedAt)}` : "noch nicht geladen"}</p>
                    {source.lastSyncError ? <p className="mt-1 text-xs text-amber-800">{source.lastSyncError}</p> : null}
                    <div className="mt-2 flex gap-2">
                      <form action={syncCalendarSourceAction.bind(null, source.id)}><Button type="submit" size="sm" variant="secondary">Jetzt laden</Button></form>
                      <form action={deleteCalendarSourceAction.bind(null, source.id)}><ConfirmButton question={`„${source.name}“ mit allen importierten Terminen entfernen?`}>Entfernen</ConfirmButton></form>
                    </div>
                  </div>
                ))}
              </div>
            </Drawer>
          </>
        ) : null}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodNav previous={href(dateKey(shiftView(view, date, -1)))} today={href(todayKey)} next={href(dateKey(shiftView(view, date, 1)))} title={formatViewTitle(view, date)} />
        <ViewSwitch views={calendarViews} view={view} href={Object.fromEntries(calendarViews.map(({ key }) => [key, `/app/calendar?view=${key}&date=${defaultDate}`]))} cookie={calendarViewCookie} className="grid-cols-[1fr_1fr_1.4fr_1fr_1fr]" />
      </div>

      {members.length > 0 ? (
        <PeopleFilter people={[null, ...members].map((member) => ({ key: member?.id ?? wholeFamilyKey, name: member?.name ?? "Ganze Familie", dot: colorOf(member).dot }))} hidden={hidden} cookie={calendarHiddenCookie}>
          {days.some((day) => day.school) ? <span className="flex items-center gap-1.5 px-2"><span aria-hidden="true" className="h-1 w-4 rounded-full bg-sky-500" />Schulferien</span> : null}
        </PeopleFilter>
      ) : null}

      {view === "year" ? <YearGrid days={days} todayKey={todayKey} /> : null}
      {view === "month" ? <MonthGrid days={days} todayKey={todayKey} month={date.getUTCMonth()} /> : null}
      {view === "fourweeks" ? <MonthGrid days={days} todayKey={todayKey} /> : null}
      {view === "week" ? (
        <WeekGrid
          days={days}
          todayKey={todayKey}
          dayClassName="lg:min-h-[calc(100dvh-14.5rem)]"
          renderDay={(index) => days[index].events.length === 0 ? <p className="px-1 text-xs text-slate-500">{days[index].hiddenCount > 0 ? hiddenLabel(days[index].hiddenCount) : "frei"}</p> : days[index].events.map((event) => renderEvent(event, days[index].date))}
        />
      ) : null}
      {view === "day" ? (
        <section className={`grid max-w-3xl content-start gap-2 rounded-3xl border p-4 lg:rounded-2xl ${dayTone(days[0].date, days[0].holiday)} ${days[0].school ? schoolStripe : "shadow-sm"}`}>
          {days[0].holiday ? <p className="font-semibold text-rose-800">{days[0].holiday}</p> : null}
          {days[0].school ? <p className="font-semibold text-sky-800">{days[0].school.name}</p> : null}
          {days[0].birthdays.map(({ id, title }) => <p key={id} className="font-semibold text-fuchsia-900">🎂 {title}</p>)}
          {days[0].events.length === 0 ? <p className="text-sm text-slate-500">{days[0].hiddenCount > 0 ? `${hiddenLabel(days[0].hiddenCount)}.` : "Keine Termine an diesem Tag."}</p> : days[0].events.map((event) => renderEvent(event, days[0].date))}
        </section>
      ) : null}
    </div>
  );
}
