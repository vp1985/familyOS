import Link from "next/link";
import { DraggableTask, TaskColumn } from "@/components/tasks/task-board";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge, PageHeader } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { checklistProgressLabel } from "@/lib/checklists";
import { formatDue } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { getTasksPageData } from "@/lib/tasks";
import { usesUnlockTasks } from "@/lib/unlock-modules";
import { confirmTaskOccurrenceAction, deleteTaskOccurrenceAction, doneTaskOccurrenceAction, endTaskSeriesAction, moveTaskAction } from "./actions";

type TasksPageData = Awaited<ReturnType<typeof getTasksPageData>>;
type Task = TasksPageData["groups"][number]["items"][number];

function rewardLine(task: Task) {
  return [
    task.drachmenReward ? `${task.drachmenReward} Drachmen` : null,
    task.xpReward ? `${task.xpReward} XP` : null,
    task.moneyRewardCents ? formatCents(task.moneyRewardCents) : null,
    task.fixedAmountCents ? `${formatCents(task.fixedAmountCents)} Lohn` : null,
    task.hourlyRateCents ? `${formatCents(task.hourlyRateCents)}/Std.` : null,
    task.badgeRewardTitle ? `Badge: ${task.badgeRewardTitle}` : null,
  ].filter(Boolean).join(" · ");
}

function TaskCard({ task, today, canManage, showUnlock }: { task: Task; today: Date; canManage: boolean; showUnlock: boolean }) {
  const rewards = rewardLine(task);
  const isOpen = task.status === "open" || task.status === "in_progress";
  const overdue = isOpen && task.dueAt !== null && task.dueAt.getTime() <= today.getTime() - 24 * 60 * 60 * 1000;
  const isSeries = task.taskTemplate.recurrenceType !== "once" && task.taskTemplate.isActive;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
      <h4 className="font-semibold break-words text-slate-950">{task.titleSnapshot}</h4>
      <p className="mt-0.5 text-xs text-slate-500">
        <MemberName member={task.member} /> · <span className={overdue ? "font-semibold text-rose-700" : undefined}>{overdue ? "überfällig seit " : ""}{formatDue(task.dueAt)}</span>
        {isSeries ? <span title="Wiederkehrende Aufgabe"> · 🔁</span> : null}
        {showUnlock && task.taskTemplate.requiredForUnlock ? <span title="Vor dem Freischalten nötig"> · 🔓</span> : null}
      </p>
      {task.taskTemplate.description && isOpen ? <p className="mt-2 text-xs break-words text-slate-600">{task.taskTemplate.description}</p> : null}
      {task.subtasks.length > 0 && isOpen ? (
        <ul className="mt-2 list-disc pl-4 text-xs text-slate-600">
          {task.subtasks.map((subtask) => <li key={subtask.id}>{subtask.titleSnapshot}</li>)}
        </ul>
      ) : null}
      {task.checklistInstances.map((list) => (
        <Link key={list.id} href="/app/checklists" className="mt-2 block text-xs font-semibold text-teal-800 hover:underline">☑ {list.titleSnapshot}: {checklistProgressLabel(list.items)}</Link>
      ))}
      {rewards ? <p className="mt-2 text-xs font-semibold text-emerald-800">{rewards}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {isOpen ? <form action={doneTaskOccurrenceAction.bind(null, task.id)}><Button type="submit" size="sm">Erledigt</Button></form> : null}
        {canManage && task.status === "open" ? <form action={moveTaskAction.bind(null, task.id, "in_progress")}><Button type="submit" size="sm" variant="secondary">Starten</Button></form> : null}
        {canManage ? <Button asChild size="sm" variant="ghost"><Link href={`/app/tasks/${task.id}/time`}>{task.timeEntries.length > 0 ? "⏱ läuft" : "⏱ Zeit"}</Link></Button> : null}
        {canManage && task.status === "done" ? <form action={confirmTaskOccurrenceAction.bind(null, task.id)}><Button type="submit" size="sm">Bestätigen</Button></form> : null}
        {canManage && task.status === "done" ? <form action={moveTaskAction.bind(null, task.id, "open")}><Button type="submit" size="sm" variant="secondary">Zurückgeben</Button></form> : null}
        {canManage && task.status !== "confirmed" ? (
          <details className="min-w-0">
            <summary className="cursor-pointer list-none rounded-xl px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100" aria-label={`Weitere Aktionen für ${task.titleSnapshot}`}>•••</summary>
            <div className="mt-1 flex flex-wrap gap-1">
              {isOpen && task.taskTemplate.isActive ? <Button asChild size="sm" variant="ghost"><Link href={`/app/tasks/edit/${task.taskTemplateId}`}>Bearbeiten</Link></Button> : null}
              <form action={moveTaskAction.bind(null, task.id, "skipped")}><Button type="submit" size="sm" variant="ghost">Überspringen</Button></form>
              <form action={deleteTaskOccurrenceAction.bind(null, task.id)}><ConfirmButton question={`„${task.titleSnapshot}“ löschen?`}>Löschen</ConfirmButton></form>
              {isSeries ? <form action={endTaskSeriesAction.bind(null, task.id)}><ConfirmButton question="Serie beenden? Künftige offene Termine werden entfernt.">Serie beenden</ConfirmButton></form> : null}
            </div>
          </details>
        ) : null}
      </div>
    </article>
  );
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ person?: string; alle?: string }> }) {
  const params = await searchParams;
  const { context, members, groups, today, hiddenUpcomingCount } = await getTasksPageData({ memberId: params.person, showAll: params.alle === "1" });
  const { canManage } = context;
  const showUnlock = await usesUnlockTasks(context.family);
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const allHref = `/app/tasks?${new URLSearchParams({ ...(params.person ? { person: params.person } : {}), alle: "1" })}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Aufgaben"
        description={canManage ? "Am PC lassen sich Karten zwischen den Spalten ziehen. Bestätigen bucht die Belohnung." : "Hake ab, was erledigt ist. Eltern bestätigen danach."}
        actions={canManage ? <><Button asChild><Link href="/app/tasks/new">Aufgabe anlegen</Link></Button><Button asChild variant="secondary"><Link href="/app/tasks/reference-run">Probelauf</Link></Button></> : null}
      />

      {members.length > 1 ? (
        <nav aria-label="Nach Person filtern" className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant={params.person ? "secondary" : "primary"}><Link href="/app/tasks">Alle</Link></Button>
          {members.map((member) => (
            <Button key={member.id} asChild size="sm" variant={params.person === member.id ? "primary" : "secondary"}>
              <Link href={`/app/tasks?person=${member.id}`}><MemberName member={member} /></Link>
            </Button>
          ))}
        </nav>
      ) : null}

      {total === 0 ? (
        <EmptyState title="Keine Aufgaben" description={canManage ? "Lege Aufgaben an, auf Wunsch mit Wiederholung und Belohnung." : "Für die nächsten Tage ist nichts geplant."} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-4">
          {groups.map((group) => (
            <TaskColumn key={group.status} move={canManage ? async (id) => { "use server"; await moveTaskAction(id, group.status); } : undefined}>
              <h3 className="flex items-center justify-between px-1 text-sm font-semibold text-slate-700">{group.label}<Badge>{group.items.length}</Badge></h3>
              {group.items.length === 0 ? <p className="px-1 text-sm text-slate-500">Leer</p> : null}
              {group.items.map((task) => (
                <DraggableTask key={task.id} id={task.id} enabled={canManage && task.status !== "confirmed"}>
                  <TaskCard task={task} today={today} canManage={canManage} showUnlock={showUnlock} />
                </DraggableTask>
              ))}
            </TaskColumn>
          ))}
        </div>
      )}

      {hiddenUpcomingCount > 0 ? (
        <p className="text-sm text-slate-600">{hiddenUpcomingCount} weitere Termine liegen mehr als 7 Tage in der Zukunft. <Link className="font-semibold text-emerald-700 hover:underline" href={allHref}>Alle zeigen</Link></p>
      ) : null}
    </div>
  );
}
