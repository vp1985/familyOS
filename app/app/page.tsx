import Link from "next/link";
import { redirect } from "next/navigation";
import { SchoolPanel } from "@/components/timetable/school-panel";
import { Button } from "@/components/ui/button";
import { Badge, Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { getBackupStatus } from "@/lib/backup-status";
import { eventTimeLabel } from "@/lib/calendar";
import { formatActivityLine, getCaregiverDashboardData, getDashboardData } from "@/lib/dashboard";
import { requireFamilyContext } from "@/lib/family-context";
import { getUpcomingBirthdays, type Birthday } from "@/lib/birthdays";
import { getNextHolidays } from "@/lib/holidays";
import { getSchoolHolidayNotice } from "@/lib/school-holidays";
import { formatInstant, startOfWallDay, wallNow } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { personPath } from "@/lib/people";
import { trainingLabel } from "@/lib/trainings";
import type { UnlockSummary } from "@/lib/unlocks";
import { confirmDashboardTaskAction, markDashboardTaskDoneAction, returnDashboardTaskAction } from "./actions";

function todayLabel() {
  return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(wallNow());
}

function MoreLink({ href, children = "Alle" }: { href: string; children?: React.ReactNode }) {
  return <Link href={href} className="text-sm font-semibold text-emerald-700 hover:underline">{children}</Link>;
}

type EventItem = { id: string; title: string; memberName: string; startsAt: Date; endsAt?: Date | null; allDay?: boolean };

/** `canPlanGifts` fehlt bei der Betreuung: Sie darf „Beziehungen“ nicht öffnen. */
function EventsPanel({ events, birthdays, holidayState, canPlanGifts }: { events: EventItem[]; birthdays: Birthday[]; holidayState: string | null; canPlanGifts?: (personId: string) => boolean }) {
  const dayStart = startOfWallDay(wallNow());
  const holidays = getNextHolidays(holidayState, dayStart);
  const school = getSchoolHolidayNotice(holidayState, dayStart);
  return (
    <Panel title="Termine heute" action={<MoreLink href="/app/calendar">Kalender</MoreLink>}>
      {holidays.today ? <Row className="bg-rose-50" title={holidays.today} detail="Heute ist Feiertag" /> : null}
      {holidays.tomorrow ? <Row className="bg-rose-50" title={holidays.tomorrow} detail="Morgen ist Feiertag" /> : null}
      {getUpcomingBirthdays(birthdays, dayStart).map(({ id, title, when }) => <Row key={`${id}-${when}`} className="bg-fuchsia-50" title={`🎂 ${title}`} detail={when} end={canPlanGifts?.(id) ? <MoreLink href={personPath(id)}>Geschenke</MoreLink> : null} />)}
      {school ? <Row className="bg-sky-50" title={school.title} detail={school.detail} /> : null}
      {events.length === 0 ? <Hint>Heute steht nichts mehr an.</Hint> : null}
      {events.map((event) => <Row key={event.id} title={event.title} detail={event.memberName} end={<Badge>{eventTimeLabel(event, dayStart)}</Badge>} />)}
    </Panel>
  );
}

function MealsPanel({ meals, shoppingCount }: { meals: Array<{ id: string; dishName: string; detail: string }>; shoppingCount: number }) {
  return (
    <Panel title="Essen heute" action={<MoreLink href="/app/meals">Essensplan</MoreLink>}>
      {meals.length === 0 ? <Hint>Für heute ist nichts geplant.</Hint> : null}
      {meals.map((meal) => <Row key={meal.id} title={meal.dishName} detail={meal.detail} />)}
      <Row title="🛒 Einkaufsliste" detail={shoppingCount === 0 ? "nichts offen" : `${shoppingCount} offen`} end={<MoreLink href="/app/shopping">Öffnen</MoreLink>} />
    </Panel>
  );
}

function DoneButton({ occurrenceId }: { occurrenceId: string }) {
  return (
    <form action={markDashboardTaskDoneAction}>
      <input type="hidden" name="occurrenceId" value={occurrenceId} />
      <Button type="submit" variant="secondary" size="sm">Erledigt</Button>
    </form>
  );
}

function ReviewButtons({ occurrenceId }: { occurrenceId: string }) {
  return (
    <form className="flex gap-1.5">
      <input type="hidden" name="occurrenceId" value={occurrenceId} />
      <Button type="submit" size="sm" formAction={confirmDashboardTaskAction}>Stimmt</Button>
      <Button type="submit" size="sm" variant="secondary" formAction={returnDashboardTaskAction}>Stimmt nicht</Button>
    </form>
  );
}

function UnlocksPanel({ children }: { children: UnlockSummary[] }) {
  const time = (date: Date) => formatInstant(date, { timeStyle: "short" });
  return (
    <Panel title="Heute freigeschaltet">
      {children.map((child) => (
        <div key={child.id} className="grid gap-2">
          <h4 className="px-1 text-sm font-semibold text-slate-700"><MemberName member={child} /></h4>
          {child.unlocks.map((unlock) => (
            <Row key={unlock.id} title={unlock.services.join(", ")} detail={`${time(unlock.startsAt)} bis ${time(unlock.endsAt)} Uhr · ${unlock.devices.join(", ")}`} end={!unlock.tasksChecked ? <Badge tone="red">Aufgaben nicht geprüft</Badge> : unlock.status !== "confirmed" ? <Badge tone="amber">nicht bestätigt</Badge> : null} />
          ))}
          {child.tasks.length === 0 ? <Hint>Keine Aufgaben vor dem Freischalten nötig.</Hint> : null}
          {child.tasks.map((task) => (
            <Row key={task.id} className={task.status === "done" ? "bg-amber-50" : undefined} title={task.title} detail={task.status === "done" ? "als erledigt gemeldet" : undefined}
              end={task.status === "done" ? <ReviewButtons occurrenceId={task.id} /> : task.status === "confirmed" ? <Badge tone="green">bestätigt</Badge> : <Badge tone="red">offen</Badge>} />
          ))}
        </div>
      ))}
    </Panel>
  );
}

export default async function AppDashboardPage() {
  const { role } = await requireFamilyContext();
  if (role === "child") redirect("/app/kids");
  return role === "viewer" ? <CaregiverDashboard /> : <ParentDashboard />;
}

async function CaregiverDashboard() {
  const { context, tasks, events, birthdays, meals, shoppingCount, school } = await getCaregiverDashboardData();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={todayLabel()} title={`Hallo ${context.user.name}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Heute offene Aufgaben" badge={tasks.length} action={<MoreLink href="/app/tasks" />}>
          {tasks.length === 0 ? <Hint>Alles erledigt.</Hint> : null}
          {tasks.map((task) => <Row key={task.id} title={task.titleSnapshot} detail={<MemberName member={task.member} fallback="" />} end={<DoneButton occurrenceId={task.id} />} />)}
        </Panel>
        <SchoolPanel entries={school} showNames />
        <EventsPanel events={events.map((event) => ({ ...event, memberName: event.member?.name ?? "Familie" }))} birthdays={birthdays} holidayState={context.family.holidayState} />
        <MealsPanel meals={meals} shoppingCount={shoppingCount} />
      </div>
    </div>
  );
}

async function ParentDashboard() {
  const { context, members, activeConsequences, badges, pointLeaders, summary, agenda, birthdays, meals, shoppingCount, school, workReviews, trainings, unlocks } = await getDashboardData();
  const shownAbove = new Set(unlocks.flatMap((child) => child.tasks.map((task) => task.id)));
  const confirmations = agenda.pendingConfirmations.filter((item) => !shownAbove.has(item.id));
  const backup = await getBackupStatus();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={todayLabel()}
        title={`Hallo ${context.user.name}`}
        actions={<><Button asChild><Link href="/app/tasks/new">Aufgabe anlegen</Link></Button><Button asChild variant="secondary"><Link href="/app/calendar">Kalender</Link></Button></>}
      />

      {backup.state === "stale" ? <Row className="bg-rose-50" title="Die Datensicherung ist überfällig" detail="Prüfe auf dem NAS, ob der Dienst „backup“ läuft." end={<MoreLink href="/app/settings">Details</MoreLink>} /> : null}

      {members.length <= 1 ? (
        <Panel title="Los geht’s">
          <Hint>Lege zuerst Profile für alle in der Familie an. Danach kannst du Aufgaben verteilen, Konten führen und Termine zuordnen.</Hint>
          <Button asChild className="justify-self-start"><Link href="/app/family">Profile anlegen</Link></Button>
        </Panel>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Heute offene Aufgaben" value={summary.stats.todayOpenTasks ?? 0} />
        <Stat label="Zu bestätigen" value={agenda.pendingConfirmations.length + workReviews.times + workReviews.payouts} />
        <Stat label="Aktive Folgen" value={summary.stats.activeConsequences} />
        <Stat label="Guthaben der Kinder" value={formatCents(summary.stats.totalFinanceCents)} />
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {unlocks.length > 0 ? <UnlocksPanel>{unlocks}</UnlocksPanel> : null}

        <Panel title="Fällige Aufgaben" action={<MoreLink href="/app/tasks" />}>
          {agenda.todayTasks.length === 0 ? <Hint>Heute ist nichts offen.</Hint> : null}
          {agenda.todayTasks.map((task) => <Row key={task.id} title={task.title} detail={task.memberName} end={<DoneButton occurrenceId={task.id} />} />)}
        </Panel>

        {confirmations.length + workReviews.times + workReviews.payouts > 0 ? (
          <Panel title="Zu bestätigen">
            {workReviews.times > 0 ? <Row className="bg-amber-50" title={`${workReviews.times} Arbeitszeit${workReviews.times === 1 ? "" : "en"} prüfen`} end={<MoreLink href="/app/work-account" />} /> : null}
            {workReviews.payouts > 0 ? <Row className="bg-amber-50" title={`${workReviews.payouts} Auszahlung${workReviews.payouts === 1 ? "" : "en"} offen`} end={<MoreLink href="/app/work-account" />} /> : null}
            {confirmations.map((item) => (
              <Row
                key={item.id}
                className="bg-amber-50"
                title={item.title}
                detail={item.memberName}
                end={<ReviewButtons occurrenceId={item.id} />}
              />
            ))}
          </Panel>
        ) : null}

        <SchoolPanel entries={school} showNames />
        <EventsPanel events={agenda.upcomingEvents} birthdays={birthdays} holidayState={context.family.holidayState} canPlanGifts={(personId) => personId !== context.familyMemberId} />
        <MealsPanel meals={meals} shoppingCount={shoppingCount} />

        {trainings.length > 0 ? (
          <Panel title="Training diese Woche" action={<MoreLink href="/app/training" />}>
            {trainings.map((person) => <Row key={person.id} title={<MemberName member={person} />} end={trainingLabel(person)} />)}
          </Panel>
        ) : null}

        {activeConsequences.length > 0 ? (
          <Panel title="Aktive Folgen" action={<MoreLink href="/app/consequences" />}>
            {activeConsequences.map((consequence) => <Row key={consequence.id} title={consequence.title} detail={consequence.member.name} />)}
          </Panel>
        ) : null}

        {pointLeaders.length > 0 ? (
          <Panel title="Punkte" action={<MoreLink href="/app/rewards">Belohnen</MoreLink>}>
            {pointLeaders.map((leader) => <Row key={leader.member.id} title={<MemberName member={leader.member} />} end={<strong>{leader.points}</strong>} />)}
            {badges.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {badges.map((badge) => <Badge key={badge.id} tone="amber">{badge.icon} {badge.title} · {badge.member.name}</Badge>)}
              </div>
            ) : null}
          </Panel>
        ) : null}

        {summary.recentActivity.length > 0 ? (
          <Panel title="Letzte Bewegungen" action={<MoreLink href="/app/finance">Kinderkonten</MoreLink>}>
            {summary.recentActivity.map((activity) => (
              <Row key={activity.id} title={<span className="font-normal text-slate-700">{activity.type === "money" ? "💶" : "⭐"} {formatActivityLine(activity)}</span>} />
            ))}
          </Panel>
        ) : null}
      </div>

      <nav aria-label="Schnellzugriff" className="flex flex-wrap gap-2">
        {[["/app/kids", "🧒 Kinder-Modus"], ["/app/budget", "📊 Haushalt"], ["/app/planning", "🗓️ Planung"], ["/app/tools", "🧰 Tools"]].map(([href, label]) => (
          <Button key={href} asChild variant="secondary" size="sm"><Link href={href}>{label}</Link></Button>
        ))}
      </nav>
    </div>
  );
}
