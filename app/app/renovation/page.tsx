import Link from "next/link";
import { createRenovationProjectAction } from "@/app/app/renovation/actions";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { Badge, PageHeader } from "@/components/ui/page";
import { formatCents } from "@/lib/money";
import { getRenovationProjects, renovationProjectStatusLabel, roomMetricsFromMillimeters } from "@/lib/renovation";

export default async function RenovationPage() {
  const { projects } = await getRenovationProjects();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Renovierung"
        description="Räume, Material, Aufgaben und Budget."
        actions={(
          <Drawer label="Renovierung anlegen" title="Renovierung anlegen">
            <form action={createRenovationProjectAction} className="grid gap-4">
              <FormField label="Titel" name="title" placeholder="z. B. Kinderzimmer renovieren" minLength={2} required />
              <TextareaField label="Beschreibung (optional)" name="description" />
              <FormField label="Budget in € (optional)" name="budget" inputMode="decimal" placeholder="1200,00" />
              <Button type="submit">Speichern</Button>
            </form>
          </Drawer>
        )}
      />
      {projects.length === 0 ? <EmptyState title="Noch keine Renovierung" description="Lege ein Vorhaben an, danach kommen Räume und Aufgaben dazu." /> : null}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <Link key={project.id} href={`/app/renovation/${project.id}`} className="block rounded-3xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-400 lg:rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold break-words">{project.title}</h3>
              <Badge>{renovationProjectStatusLabel(project.status)}</Badge>
            </div>
            {project.description ? <p className="mt-1 text-sm text-slate-600">{project.description}</p> : null}
            <p className="mt-3 flex justify-between gap-3 text-sm text-slate-600">
              <span>{project.rooms.length} Räume · {project.rooms.reduce((sum, room) => sum + (roomMetricsFromMillimeters(room)?.floorAreaM2 ?? 0), 0).toLocaleString("de-DE", { maximumFractionDigits: 1 })} m²</span>
              <strong className="text-slate-950">{project.budgetCents ? formatCents(project.budgetCents) : "kein Budget"}</strong>
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
