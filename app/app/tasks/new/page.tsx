import { createTaskTemplateAction } from "@/app/app/tasks/actions";
import { TaskFormFields } from "@/components/tasks/task-form-fields";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page";
import { requireFamilyContext } from "@/lib/family-context";
import { referenceRunMinutes } from "@/lib/task-reference-runs";
import { getNewTaskPageData } from "@/lib/tasks";
import { usesUnlockTasks } from "@/lib/unlock-modules";
import { usesTrainings } from "@/lib/trainings";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ probelauf?: string }> }) {
  const { members, referenceRun } = await getNewTaskPageData((await searchParams).probelauf);
  const { family } = await requireFamilyContext();
  const [showUnlock, showTraining] = await Promise.all([usesUnlockTasks(family), usesTrainings(family.id)]);
  const referenceMinutes = referenceRun ? referenceRunMinutes(referenceRun) : null;
  if (members.length === 0) return <EmptyState title="Noch keine Familienprofile" description="Lege zuerst unter Familie Personen an, dann können Aufgaben zugewiesen werden." />;

  return (
    <form action={createTaskTemplateAction} className="space-y-5">
      <PageHeader eyebrow="Aufgaben" title="Aufgabe anlegen" description={referenceMinutes ? `Aus deinem Probelauf mit ${referenceMinutes} Minuten. Passe die Dauer für das Kind an.` : undefined} actions={<Button type="submit">Aufgabe speichern</Button>} />
      {referenceRun ? <input type="hidden" name="referenceRunId" value={referenceRun.id} /> : null}
      <TaskFormFields members={members} showUnlock={showUnlock} showTraining={showTraining} holidayState={family.holidayState} defaults={{ title: referenceRun?.title, description: referenceRun?.note, expectedChildDurationMinutes: referenceMinutes, subtasks: referenceRun?.steps }} />
      <Button type="submit" className="w-full lg:hidden">Aufgabe speichern</Button>
    </form>
  );
}
