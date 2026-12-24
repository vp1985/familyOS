import Link from "next/link";
import { createCalendarEventAction, createCalendarSourceAction, deleteCalendarEventAction, deleteCalendarSourceAction, syncCalendarSourceAction, updateCalendarEventAction } from "@/app/app/calendar/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, MemberSelect, TextareaField } from "@/components/ui/form-field";
import { Hint, PageHeader } from "@/components/ui/page";
import { WeekGrid, WeekNav } from "@/components/ui/week-nav";
import { eventTimeLabel, formatTime, getCalendarPageData } from "@/lib/calendar";
import { addWallDays, formatInstant, todayKey as currentDayKey } from "@/lib/local-time";

type CalendarData = Awaited<ReturnType<typeof getCalendarPageData>>;
type CalendarEvent = CalendarData["days"][number]["events"][number];

const dateKey = (date: Date) => date.toISOString().slice(0, 10);

function EventForm({ members, event, date, action }: { members: CalendarData["members"]; event?: CalendarEvent; date: string; action: (formData: FormData) => Promise<void> }) {
  const timed = event && !event.allDay;
  const lastDay = event?.endsAt ? (event.allDay ? addWallDays(event.endsAt, -1) : event.endsAt) : null;
  return (
    <form action={action} className="grid gap-4">
      <FormField label="Titel" name="title" defaultValue={event?.title} placeholder="z. B. Fußballtraining" minLength={2} required />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Datum" name="date" type="date" defaultValue={event ? dateKey(event.startsAt) : date} required />
        <FormField label="Uhrzeit" name="time" type="time" defaultValue={timed ? formatTime(event.startsAt) : ""} hint="Leer = ganztägig" />
        <FormField label="Bis Datum (optional)" name="endDate" type="date" defaultValue={lastDay ? dateKey(lastDay) : ""} />
        <FormField label="Bis Uhrzeit (optional)" name="endTime" type="time" defaultValue={timed && event.endsAt ? formatTime(event.endsAt) : ""} />
      </div>
      <MemberSelect members={members} emptyLabel="Ganze Familie" defaultValue={event?.familyMemberId ?? ""} />
      <FormField label="Ort (optional)" name="location" defaultValue={event?.location ?? ""} />
      <TextareaField label="Notiz (optional)" name="description" defaultValue={event?.description ?? ""} />
      <Button type="submit">Termin speichern</Button>
    </form>
  );
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string; event?: string }> }) {
  const params = await searchParams;
  const { context, members, sources, week, days, todayKey } = await getCalendarPageData(params.week);
  const { canManage } = context;
  const defaultDate = todayKey >= dateKey(week.start) && todayKey < dateKey(week.end) ? currentDayKey() : dateKey(week.start);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender"
        actions={canManage ? (
          <>
            <Drawer label="Termin eintragen" title="Termin eintragen"><EventForm members={members} date={defaultDate} action={createCalendarEventAction} /></Drawer>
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

      <WeekNav path="/app/calendar" week={week} />

      <WeekGrid
        days={days}
        todayKey={todayKey}
        renderDay={(index) => days[index].events.length === 0 ? <p className="px-1 text-xs text-slate-400">frei</p> : days[index].events.map((event) => (
          <article key={event.id} className={`min-w-0 rounded-xl bg-slate-50 px-2.5 py-2 text-sm ${params.event === event.id ? "ring-2 ring-emerald-400" : ""}`}>
            <p className="text-xs font-semibold text-emerald-700">{eventTimeLabel(event, days[index].date)}</p>
            <p className="font-semibold break-words text-slate-950">{event.title}</p>
            <p className="text-xs break-words text-slate-500">{event.member?.name ?? "Familie"}{event.location ? ` · ${event.location}` : ""}</p>
            {event.description ? <p className="mt-1 line-clamp-4 text-xs break-words whitespace-pre-line text-slate-600">{event.description}</p> : null}
            {event.source ? <p className="mt-1 text-xs text-slate-400">aus {event.source.name}</p> : null}
            {canManage && event.planningEvent ? <Link href={`/app/planning/${event.planningEvent.id}`} className="mt-1 block text-xs font-semibold text-emerald-700 hover:underline">Zugehörige Planung öffnen</Link> : null}
            {canManage && !event.sourceId && !event.planningEvent ? (
              <Drawer label="Bearbeiten" title="Termin bearbeiten" variant="ghost" size="sm" className="-ml-2 min-h-7 px-2">
                <EventForm members={members} event={event} date={defaultDate} action={updateCalendarEventAction.bind(null, event.id)} />
                <form action={deleteCalendarEventAction.bind(null, event.id)} className="mt-3"><ConfirmButton question={`„${event.title}“ löschen?`}>Termin löschen</ConfirmButton></form>
              </Drawer>
            ) : null}
          </article>
        ))}
      />
    </div>
  );
}
