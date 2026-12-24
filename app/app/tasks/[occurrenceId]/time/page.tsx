import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveTimer } from "@/components/tasks/live-timer";
import { TimeReviewActions, timeStatusLabel } from "@/components/tasks/time-review";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { requireFamilyActor } from "@/lib/family-context";
import { formatInstant, toLocalDateTimeInput } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { getTemplateTimeStatistics, type DurationSummary } from "@/lib/task-time-statistics";
import { describeTimeEntry, getOccurrenceTimeData } from "@/lib/task-time-store";
import { addManualTimeAction, applyEstimateAction, startTimerAction, timerAction } from "./actions";

const eventLabels: Record<string, string> = { STARTED: "Gestartet", PAUSED: "Pause", RESUMED: "Weiter", COMPLETED: "Gestoppt", CANCELLED: "Abgebrochen", REVIEWED: "Prüfung", IMPORTED: "Importiert", CORRECTED: "Korrektur", MIDNIGHT_STOP: "Um Mitternacht automatisch gestoppt" };

function rangeText(summary: DurationSummary) {
  return `${summary.count}× gemessen, meist ${summary.medianMinutes} Min. (${summary.minMinutes}–${summary.maxMinutes})`;
}

export default async function TaskTimePage({ params }: { params: Promise<{ occurrenceId: string }> }) {
  const { occurrenceId } = await params;
  const actor = await requireFamilyActor();
  const canManage = actor.childMemberId === null;
  const data = await getOccurrenceTimeData(actor, occurrenceId);
  if (!data) redirect(canManage ? "/app/tasks?error=invalid-task" : "/app/kids?error=invalid-task");

  const { occurrence, running } = data;
  const statistics = canManage ? await getTemplateTimeStatistics(actor.familyId, occurrence.taskTemplate.id) : null;
  const current = occurrence.timeEntries.find((entry) => entry.status === "RUNNING" || entry.status === "PAUSED");
  const isPaidChild = occurrence.member.role === "child" && occurrence.payMode !== "NONE";
  const canStart = occurrence.status === "open" || occurrence.status === "in_progress";
  const path = `/app/tasks/${occurrence.id}/time`;
  const pay = !isPaidChild ? "Unbezahlt" : occurrence.payMode === "HOURLY_RATE" ? `${formatCents(occurrence.hourlyRateCents ?? 0)} pro Stunde` : `${formatCents(occurrence.fixedAmountCents ?? 0)} Festbetrag`;
  const suggestions = statistics ? [...statistics.children.map((child) => ({ key: child.childId, title: child.name, ...child })), ...(statistics.reference ? [{ key: "reference", title: "Probelauf Eltern", ...statistics.reference }] : [])] : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${occurrence.member.name} · ${pay}${occurrence.expectedChildDurationMinutes ? ` · geschätzt ${occurrence.expectedChildDurationMinutes} Min.` : ""}`}
        title={occurrence.titleSnapshot}
        description={occurrence.taskTemplate.description}
        actions={<Button asChild variant="secondary"><Link href={canManage ? "/app/tasks" : "/app/kids"}>Zurück</Link></Button>}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="grid gap-4">
          <Panel bodyClassName="gap-4">
            {current ? (
              <>
                <LiveTimer
                  key={`${current.status}-${current.updatedAt.getTime()}`}
                  workedMs={describeTimeEntry(current).workedMs}
                  running={current.status === "RUNNING"}
                  hourlyRateCents={current.hourlyRateCents}
                  warningMinutes={current.timerWarningMinutes}
                />
                <form action={timerAction.bind(null, occurrence.id, current.id, current.status === "RUNNING" ? "PAUSE" : "RESUME")}>
                  <Button type="submit" variant="secondary" className="min-h-12 w-full text-base">{current.status === "RUNNING" ? "Pause" : "Weiter"}</Button>
                </form>
                <form action={timerAction.bind(null, occurrence.id, current.id, "COMPLETE")}><Button type="submit" className="min-h-14 w-full text-lg">Stopp</Button></form>
                <Drawer label="Messung abbrechen" title="Messung abbrechen" size="sm" variant="ghost">
                  <form action={timerAction.bind(null, occurrence.id, current.id, "CANCEL")} className="grid gap-4">
                    <FormField label="Grund" name="reason" minLength={3} placeholder="z. B. falsche Aufgabe" required />
                    <Button type="submit" variant="danger">Abbrechen und nicht zählen</Button>
                  </form>
                </Drawer>
              </>
            ) : running ? (
              <Hint>Für {occurrence.member.name} läuft schon „{running.taskOccurrence.titleSnapshot}“. <Link className="font-semibold text-emerald-700 hover:underline" href={`/app/tasks/${running.taskOccurrence.id}/time`}>Dorthin</Link></Hint>
            ) : canStart ? (
              <form action={startTimerAction.bind(null, occurrence.id)}><Button type="submit" className="min-h-14 w-full text-lg">Start</Button></form>
            ) : <Hint>Die Aufgabe ist abgeschlossen. Zeiten lassen sich noch nachtragen.</Hint>}
            <p className="text-center text-xs text-slate-500">Die Aufgabe hakst du danach extra ab. Vergessene Zeiten stoppen um Mitternacht.</p>
          </Panel>
          {occurrence.subtasks.length > 0 ? (
            <Panel title="Schritte"><ol className="list-decimal pl-5 text-sm text-slate-700">{occurrence.subtasks.map((subtask) => <li key={subtask.id}>{subtask.titleSnapshot}</li>)}</ol></Panel>
          ) : null}
          {suggestions.length > 0 ? (
            <Panel title="Wie lange dauert das?">
              {suggestions.map((entry) => (
                <Row
                  key={entry.key}
                  title={entry.title}
                  detail={rangeText(entry)}
                  end={(
                    <form action={applyEstimateAction.bind(null, occurrence.id, occurrence.taskTemplate.id)}>
                      <input type="hidden" name="minutes" value={entry.suggestedMinutes} />
                      <Button type="submit" size="sm" variant="secondary">{entry.suggestedMinutes} Min. übernehmen</Button>
                    </form>
                  )}
                />
              ))}
            </Panel>
          ) : null}
        </div>

        <Panel
          title="Zeiten"
          badge={occurrence.timeEntries.length}
          action={(
            <Drawer label="Nachtragen" title="Zeit nachtragen" size="sm" variant="secondary">
              <form action={addManualTimeAction.bind(null, occurrence.id)} className="grid gap-4">
                <FormField label="Beginn" name="startedAt" type="datetime-local" defaultValue={toLocalDateTimeInput(occurrence.timeEntries[0]?.endedAt ?? occurrence.createdAt)} required />
                <FormField label="Minuten" name="minutes" type="number" min="1" max="1440" required />
                <FormField label="Notiz (optional)" name="note" />
                <Button type="submit">Zeit speichern</Button>
              </form>
            </Drawer>
          )}
        >
          {occurrence.timeEntries.length === 0 ? <Hint>Noch keine Zeit erfasst.</Hint> : null}
          {occurrence.timeEntries.map((entry) => {
            const { workedMs, amountCents } = describeTimeEntry(entry);
            const minutes = Math.round(workedMs / 60_000);
            return (
              <article key={entry.id} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <strong>{entry.status === "CANCELLED" ? "–" : `${minutes} Min.`}</strong>
                    <p className="text-xs text-slate-500">{formatInstant(entry.startedAt)}{entry.source === "MANUAL" ? " · nachgetragen" : entry.source === "TIME_MARK_IMPORT" ? " · aus TimeMark" : ""}</p>
                  </div>
                  <div className="grid justify-items-end gap-1">
                    {entry.payMode !== "NONE" && entry.status === "COMPLETED" ? <strong>{formatCents(amountCents)}</strong> : null}
                    <Badge tone={entry.reviewStatus === "APPROVED" ? "green" : entry.reviewStatus === "REJECTED" ? "red" : entry.reviewStatus === "PENDING" || entry.reviewStatus === "RETURNED" ? "amber" : "slate"}>{timeStatusLabel(entry)}</Badge>
                  </div>
                </div>
                <details>
                  <summary className="cursor-pointer text-xs font-semibold text-slate-500">Verlauf</summary>
                  <ul className="mt-1 grid gap-0.5 text-xs text-slate-600">
                    {entry.events.map((event) => <li key={event.id}>{formatInstant(event.occurredAt)} · {eventLabels[event.type] ?? event.type}{event.actor ? ` (${event.actor.name})` : ""}{event.reason ? `: ${event.reason}` : ""}</li>)}
                  </ul>
                </details>
                <TimeReviewActions entry={{ ...entry, workedMinutes: minutes }} canManage={canManage} path={path} />
              </article>
            );
          })}
        </Panel>
      </div>
    </div>
  );
}
