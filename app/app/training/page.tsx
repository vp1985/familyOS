import Link from "next/link";
import { trainingErrors } from "@/components/settings/training-panel";
import { TrainingMonth } from "@/components/training/training-month";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, Row } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { formatViewTitle } from "@/lib/calendar-view";
import { todayKey } from "@/lib/local-time";
import { getTrainingPageData } from "@/lib/trainings";
import { withHolidays } from "@/lib/holidays";
import { cn } from "@/lib/utils";

export default async function TrainingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const text = (key: string) => typeof query[key] === "string" ? query[key] : undefined;
  const { context, month, connected, people, person, days, error } = await getTrainingPageData({ person: text("person"), month: text("month") });
  const isParent = context.childMemberId === null;
  const href = (values: { month?: string; person?: string | null }) => `/app/training?${new URLSearchParams(Object.entries({ person, month: month.start.toISOString().slice(0, 7), ...values }).flatMap(([key, value]) => value ? [[key, value]] : []))}`;

  if (!connected || !person) {
    return (
      <div className="space-y-5">
        <PageHeader title="Training" />
        <EmptyState
          title={connected ? "Noch niemand zugeordnet" : "VeraVital ist nicht verbunden"}
          description={isParent ? (connected ? "Lege in den Einstellungen fest, wer in VeraVital wer ist." : "Verbinde VeraVital in den Einstellungen, dann erscheinen hier die Trainings.") : "Frag deine Eltern, ob sie das in den Einstellungen nachholen."}
          action={isParent ? <Button asChild><Link href="/app/settings">Einstellungen</Link></Button> : undefined}
        />
      </div>
    );
  }

  const dates = Array.from({ length: Math.round((month.end.getTime() - month.start.getTime()) / 86_400_000) }, (_, index) => new Date(month.start.getTime() + index * 86_400_000));
  return (
    <div className="space-y-5">
      <PageHeader title="Training" description="Aus VeraVital. Ändern lässt es sich nur dort." />
      {people.length > 1 ? (
        <nav aria-label="Person wählen" className="flex flex-wrap gap-2">
          {people.map((member) => (
            <Link key={member.id} href={href({ person: member.id })} aria-current={member.id === person ? "true" : undefined} className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", member.id === person ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}><MemberName member={member} /></Link>
          ))}
        </nav>
      ) : null}
      <nav aria-label="Monat wählen" className="flex flex-wrap items-center gap-2">
        {month.previous ? <Button asChild size="sm" variant="secondary"><Link href={href({ month: month.previous })} aria-label="Vorheriger Monat">←</Link></Button> : <Button size="sm" variant="secondary" disabled aria-label="Kein früherer Monat">←</Button>}
        {month.next ? <Button asChild size="sm" variant="secondary"><Link href={href({ month: month.next })} aria-label="Nächster Monat">→</Link></Button> : <Button size="sm" variant="secondary" disabled aria-label="Kein späterer Monat">→</Button>}
        <h3 className="text-sm font-semibold text-slate-700">{formatViewTitle("month", month.start)}</h3>
      </nav>
      {error ? <Row className="bg-amber-50" title="Trainings konnten nicht geladen werden" detail={isParent ? trainingErrors[error] : "Versuch es später noch einmal."} /> : (
        <TrainingMonth
          key={`${person}-${month.start.toISOString()}`}
          dates={withHolidays(dates.map((date) => ({ key: date.toISOString().slice(0, 10), date })), context.family.holidayState)}
          days={days}
          todayKey={todayKey()}
        />
      )}
    </div>
  );
}
