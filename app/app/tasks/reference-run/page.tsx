import Link from "next/link";
import { LiveTimer } from "@/components/tasks/live-timer";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { requireFamilyActor, requireFamilyAdmin } from "@/lib/family-context";
import { formatInstant } from "@/lib/local-time";
import { listReferenceRuns, referenceRunMinutes } from "@/lib/task-reference-runs";
import { deleteReferenceRunAction, saveReferenceRunAction, startReferenceRunAction } from "./actions";

export default async function ReferenceRunPage() {
  await requireFamilyAdmin();
  const actor = await requireFamilyActor();
  const runs = await listReferenceRuns(actor);
  const now = new Date();
  const current = runs.find((run) => run.endedAt === null && run.createdByUserId === actor.userId);
  const finished = runs.filter((run) => run.endedAt !== null);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Aufgaben" title="Probelauf" description="Erledige eine Aufgabe einmal selbst und miss die Zeit. Daraus wird eine Vorlage mit Schritten und Dauer. Es wird nichts bezahlt." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={current ? current.title : "Neuer Probelauf"} bodyClassName="gap-4">
          {current ? (
            <>
              <LiveTimer key={current.id} workedMs={now.getTime() - current.startedAt.getTime()} running />
              <form action={saveReferenceRunAction.bind(null, current.id)} className="grid gap-4">
                <TextareaField label="Arbeitsschritte (einer pro Zeile)" name="steps" defaultValue={current.steps.join("\n")} rows={6} placeholder={"Mäher holen\nRasen mähen\nKanten schneiden"} />
                <TextareaField label="Notiz" name="note" defaultValue={current.note ?? ""} />
                <div className="grid grid-cols-2 gap-2">
                  <Button type="submit" name="intent" value="save" variant="secondary">Zwischenspeichern</Button>
                  <Button type="submit" name="intent" value="stop">Stopp</Button>
                </div>
              </form>
            </>
          ) : (
            <form action={startReferenceRunAction} className="grid gap-4">
              <FormField label="Aufgabe" name="title" placeholder="z. B. Rasen mähen" minLength={2} required />
              <Button type="submit">Start</Button>
            </form>
          )}
        </Panel>
        <Panel title="Bisherige Probeläufe" badge={finished.length}>
          {finished.length === 0 ? <Hint>Noch keine Probeläufe.</Hint> : null}
          {finished.map((run) => (
            <Row
              key={run.id}
              title={`${run.title} · ${referenceRunMinutes(run)} Min.`}
              detail={[formatInstant(run.startedAt), run.createdBy?.name, run.steps.length > 0 ? `${run.steps.length} Schritte` : null, run.taskTemplate ? `Vorlage für „${run.taskTemplate.title}“` : null].filter(Boolean).join(" · ")}
              end={(
                <>
                  <Button asChild size="sm" variant="secondary"><Link href={`/app/tasks/new?probelauf=${run.id}`}>Als Aufgabe</Link></Button>
                  <form action={deleteReferenceRunAction.bind(null, run.id)}><ConfirmButton question={`Probelauf „${run.title}“ löschen?`}>Löschen</ConfirmButton></form>
                </>
              )}
            />
          ))}
        </Panel>
      </div>
    </div>
  );
}
