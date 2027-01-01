import Link from "next/link";
import { updateTaskTemplateAction } from "@/app/app/tasks/actions";
import { TaskFormFields } from "@/components/tasks/task-form-fields";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { requireFamilyContext } from "@/lib/family-context";
import { todayKey } from "@/lib/local-time";
import { getEditTaskPageData } from "@/lib/tasks";
import { usesUnlockTasks } from "@/lib/unlock-modules";
import { usesTrainings } from "@/lib/trainings";

export default async function EditTaskPage({ params }: { params: Promise<{ templateId: string }> }) {
  const { template, members } = await getEditTaskPageData((await params).templateId);
  const { family } = await requireFamilyContext();
  const [showUnlock, showTraining] = await Promise.all([usesUnlockTasks(family), usesTrainings(family.id)]);
  const { startsAt, endsAt, ...fields } = template;
  const start = startsAt ?? template.occurrences[0]?.dueAt;

  return (
    <form action={updateTaskTemplateAction.bind(null, template.id)} className="space-y-5">
      <PageHeader
        eyebrow="Aufgaben"
        title="Aufgabe bearbeiten"
        description={template.recurrenceType === "once" ? "Gilt für alle Personen, bei denen die Aufgabe noch offen ist." : "Gilt für alle offenen Termine der Serie. Erledigte bleiben, wie sie waren."}
        actions={<><Button asChild variant="secondary"><Link href="/app/tasks">Abbrechen</Link></Button><Button type="submit">Änderungen speichern</Button></>}
      />
      <TaskFormFields
        members={members}
        showUnlock={showUnlock} showTraining={showTraining} holidayState={family.holidayState}
        defaults={{
          ...fields,
          startDate: start?.toISOString().slice(0, 10) ?? todayKey(),
          endDate: endsAt?.toISOString().slice(0, 10),
          memberIds: template.assignments.map((assignment) => assignment.familyMemberId),
          subtasks: template.subtasks.map((subtask) => subtask.title),
        }}
      />
      <Button type="submit" className="w-full lg:hidden">Änderungen speichern</Button>
    </form>
  );
}
