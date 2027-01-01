import Link from "next/link";
import { createProjectAction } from "@/app/app/projects/actions";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { Badge, PageHeader } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { formatCents } from "@/lib/money";
import { calculateProjectBalance, getProjectFormData, getProjectList } from "@/lib/projects";

function statusLabel(status: string) {
  if (status === "done") return "Abgeschlossen";
  if (status === "archived") return "Archiviert";
  return "Aktiv";
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archiv?: string }> }) {
  const [{ projects }, { members }, params] = await Promise.all([getProjectList(), getProjectFormData(), searchParams]);
  const showArchive = params.archiv === "1";
  const visible = projects.filter((project) => (project.status === "archived") === showArchive);
  const archivedCount = projects.filter((project) => project.status === "archived").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={showArchive ? "Archivierte Projekte" : "Projekte"}
        description="Gemeinsame Ausgaben sammeln und fair aufteilen, z. B. für Ausflüge oder Geburtstage."
        actions={(
          <Drawer label="Projekt anlegen" title="Projekt anlegen" disabled={members.length === 0}>
            <form action={createProjectAction} className="grid gap-4">
              <FormField label="Titel" name="title" placeholder="z. B. Freizeitpark" minLength={2} required />
              <TextareaField label="Beschreibung (optional)" name="description" />
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">Wer teilt sich die Ausgaben?</legend>
                {members.map((member) => (
                  <label key={member.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <input name="participantIds" value={member.id} type="checkbox" className="size-4" /> <MemberName member={member} />
                  </label>
                ))}
              </fieldset>
              <Button type="submit">Projekt speichern</Button>
            </form>
          </Drawer>
        )}
      />
      {visible.length === 0 ? <EmptyState title="Keine Projekte" description="Lege ein Projekt an, wenn ihr gemeinsame Ausgaben aufteilen wollt." /> : null}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {visible.map((project) => {
          const balance = calculateProjectBalance({
            members: project.participants.map(({ member }) => ({ id: member.id, name: member.name })),
            expenses: project.expenses,
            settlements: project.settlements,
          });
          const balanced = balance.rows.every((row) => row.netCents === 0);
          return (
            <Link key={project.id} href={`/app/projects/${project.id}`} className="block rounded-3xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-400 lg:rounded-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold break-words">{project.title}</h3>
                <Badge>{statusLabel(project.status)}</Badge>
              </div>
              {project.description ? <p className="mt-1 text-sm text-slate-600">{project.description}</p> : null}
              <p className="mt-3 flex items-baseline justify-between gap-3 text-sm text-slate-600">
                <span>{project.expenses.length} Ausgaben · {project.participants.length} Beteiligte</span>
                <strong className="text-lg text-slate-950">{formatCents(balance.totalCents)}</strong>
              </p>
              {project.expenses.length > 0 ? <p className="mt-1 text-xs text-slate-500">{balanced ? "ausgeglichen" : "Ausgleich offen"}</p> : null}
            </Link>
          );
        })}
      </div>
      {showArchive
        ? <Link href="/app/projects" className="text-sm font-semibold text-emerald-700 hover:underline">Zurück zu den Projekten</Link>
        : archivedCount > 0 ? <Link href="/app/projects?archiv=1" className="text-sm font-semibold text-emerald-700 hover:underline">Archiv ({archivedCount})</Link> : null}
    </div>
  );
}
