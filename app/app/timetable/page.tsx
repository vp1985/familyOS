import Link from "next/link";
import { TimetableForm } from "@/components/timetable/timetable-form";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { getHoliday } from "@/lib/holidays";
import { wallNow } from "@/lib/local-time";
import { getSchoolHoliday } from "@/lib/school-holidays";
import { getTimetablePageData } from "@/lib/timetable";
import { schoolWeekdays } from "@/lib/timetable-input";
import { cn } from "@/lib/utils";
import { saveTimetableAction } from "./actions";

export default async function TimetablePage() {
  const { context, children } = await getTimetablePageData();
  const now = wallNow();
  const { holidayState } = context.family;
  const free = getSchoolHoliday(holidayState, now)?.name ?? getHoliday(holidayState, now);

  return (
    <div className="space-y-5">
      <PageHeader title="Stundenplan" description={context.canManage ? "Erscheint auf der Startseite, bei den Kindern und auf der Familientafel. An Feiertagen und in den Ferien entfällt er dort." : undefined} />
      {free ? <Row className="bg-sky-50" title="Heute ist schulfrei" detail={free} /> : null}
      {context.canManage && !holidayState ? <Row className="bg-amber-50" title="Feiertage und Ferien sind noch nicht bekannt" detail="Wähle dafür euer Bundesland." end={<Link href="/app/settings" className="text-sm font-semibold text-emerald-700 hover:underline">Einstellungen</Link>} /> : null}
      {children.length === 0 ? <EmptyState title="Noch keine Kinderprofile" description="Lege zuerst unter Familie ein Kind an." action={context.canManage ? <Button asChild><Link href="/app/family">Profile öffnen</Link></Button> : undefined} /> : null}
      {children.map((child) => (
        <Panel
          key={child.id}
          title={<MemberName member={child} />}
          action={context.canManage ? (
            <Drawer label={child.schoolDays.length ? "Bearbeiten" : "Eintragen"} ariaLabel={`Stundenplan von ${child.name} bearbeiten`} title={`Stundenplan: ${child.name}`} size="sm" variant="secondary">
              <TimetableForm days={child.schoolDays} action={saveTimetableAction.bind(null, child.id)} />
            </Drawer>
          ) : null}
        >
          {child.schoolDays.length === 0 ? <Hint>Noch nichts eingetragen.</Hint> : (
            <div className="grid gap-2 lg:grid-cols-5">
              {schoolWeekdays.map(([weekday, label]) => {
                const day = child.schoolDays.find((entry) => entry.weekday === weekday);
                const isToday = now.getUTCDay() === weekday;
                return (
                  <section key={weekday} aria-current={isToday ? "date" : undefined} className={cn("min-w-0 rounded-xl border p-3 text-sm", isToday ? "border-emerald-500 bg-emerald-50" : "border-slate-200")}>
                    <h4 className="flex flex-wrap justify-between gap-x-2 font-semibold">{label}{day ? <span className="font-normal text-slate-600 tabular-nums">{day.startTime}–{day.endTime}</span> : null}</h4>
                    {day ? <>
                      {day.subjects.length ? <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-slate-800">{day.subjects.map((subject, index) => <li key={index} className="break-words">{subject}</li>)}</ol> : null}
                      {day.bring ? <p className="mt-2 font-semibold break-words text-amber-800">🎒 {day.bring}</p> : null}
                    </> : <p className="mt-1 text-slate-500">schulfrei</p>}
                  </section>
                );
              })}
            </div>
          )}
        </Panel>
      ))}
    </div>
  );
}
