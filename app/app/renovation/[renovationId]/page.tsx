import Link from "next/link";
import { FloorPlanSvg } from "@/components/renovation/floorplan-svg";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { formatCents } from "@/lib/money";
import {
  buildRenovationProgress,
  getRenovationProjectDetail,
  groupRenovationTasksByStatus,
  renovationProjectStatusLabel,
  renovationTaskStatusLabel,
  roomMetricsFromMillimeters,
} from "@/lib/renovation";
import {
  createRenovationRoomAction,
  createRenovationTaskAction,
  createRenovationWorkPackageAction,
  updateRenovationProjectStatusAction,
  updateRenovationTaskStatusAction,
} from "../actions";

const taskStatuses = ["OPEN", "PLANNED", "IN_PROGRESS", "BLOCKED", "DONE"] as const;

function StatusOptions() {
  return taskStatuses.map((status) => <option key={status} value={status}>{renovationTaskStatusLabel(status)}</option>);
}

const area = (value: number) => `${value.toLocaleString("de-DE", { maximumFractionDigits: 1 })} m²`;

export default async function RenovationDetailPage({ params }: { params: Promise<{ renovationId: string }> }) {
  const { renovationId } = await params;
  const { project } = await getRenovationProjectDetail(renovationId);
  const metrics = project.rooms.map((room) => roomMetricsFromMillimeters(room));
  const progress = buildRenovationProgress(project.tasks);
  const roomOptions = project.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Renovierung · ${renovationProjectStatusLabel(project.status)}`}
        title={project.title}
        description={project.description}
        actions={(
          <>
            <Drawer label="Aufgabe anlegen" title="Aufgabe anlegen">
              <form action={createRenovationTaskAction.bind(null, project.id)} className="grid gap-4">
                <FormField label="Aufgabe" name="title" placeholder="Farbe kaufen" minLength={2} required />
                <FormField label="Beschreibung (optional)" name="description" placeholder="2 Eimer Wandfarbe, Malerkrepp" />
                <SelectField label="Status" name="status" defaultValue="OPEN"><StatusOptions /></SelectField>
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Raum" name="roomId" defaultValue=""><option value="">Ohne Raum</option>{roomOptions}</SelectField>
                  <SelectField label="Arbeitspaket" name="workPackageId" defaultValue="">
                    <option value="">Ohne Paket</option>
                    {project.workPackages.map((workPackage) => <option key={workPackage.id} value={workPackage.id}>{workPackage.title}</option>)}
                  </SelectField>
                </div>
                <FormField label="Was blockiert? (nur bei Status „Blockiert“)" name="blockerNote" placeholder="z. B. Material fehlt" />
                <Button type="submit">Aufgabe speichern</Button>
              </form>
            </Drawer>
            <Drawer label="Raum anlegen" title="Raum anlegen" variant="secondary">
              <form action={createRenovationRoomAction.bind(null, project.id)} className="grid gap-4">
                <FormField label="Raumname" name="name" placeholder="Kinderzimmer" minLength={2} required />
                <input type="hidden" name="category" value="Raum" />
                <div className="grid grid-cols-3 gap-3">
                  <FormField label="Länge m" name="lengthM" inputMode="decimal" placeholder="5,20" />
                  <FormField label="Breite m" name="widthM" inputMode="decimal" placeholder="3,50" />
                  <FormField label="Höhe m" name="heightM" inputMode="decimal" placeholder="2,50" />
                </div>
                <p className="text-xs text-slate-500">L-Form, Türen, Fenster und Dachschrägen trägst du danach im Raum ein.</p>
                <Button type="submit">Raum speichern</Button>
              </form>
            </Drawer>
            <Drawer label="Arbeitspaket anlegen" title="Arbeitspaket anlegen" variant="secondary">
              <form action={createRenovationWorkPackageAction.bind(null, project.id)} className="grid gap-4">
                <FormField label="Titel" name="title" placeholder="Wände vorbereiten" minLength={2} required />
                <FormField label="Beschreibung (optional)" name="description" placeholder="Tapete entfernen, spachteln, schleifen" />
                <SelectField label="Raum" name="roomId" defaultValue=""><option value="">Gesamtes Projekt</option>{roomOptions}</SelectField>
                <Button type="submit">Arbeitspaket speichern</Button>
              </form>
            </Drawer>
            {project.status === "ACTIVE"
              ? <form action={updateRenovationProjectStatusAction.bind(null, project.id, "DONE")}><Button type="submit" variant="ghost">Abschließen</Button></form>
              : <form action={updateRenovationProjectStatusAction.bind(null, project.id, "ACTIVE")}><Button type="submit" variant="ghost">Wieder öffnen</Button></form>}
          </>
        )}
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Fortschritt" value={`${progress.percent} %`} helper={`${progress.done}/${progress.total} erledigt · ${progress.blocked} blockiert`} />
        <Stat label="Räume" value={project.rooms.length} />
        <Stat label="Bodenfläche" value={area(metrics.reduce((sum, metric) => sum + (metric?.floorAreaM2 ?? 0), 0))} />
        <Stat label="Wandfläche grob" value={area(metrics.reduce((sum, metric) => sum + (metric?.wallAreaM2 ?? 0), 0))} />
        <Stat label="Budget" value={project.budgetCents ? formatCents(project.budgetCents) : "–"} />
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-5">
        {groupRenovationTasksByStatus(project.tasks).map((group) => (
          <section key={group.status} className="grid min-w-0 gap-2 rounded-3xl bg-slate-200/60 p-3 lg:rounded-2xl">
            <h3 className="flex justify-between text-sm font-semibold text-slate-700">{group.label}<Badge>{group.tasks.length}</Badge></h3>
            {group.tasks.map((task) => (
              <article key={task.id} className="grid gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-sm lg:rounded-xl">
                <h4 className="font-semibold break-words">{task.title}</h4>
                {task.room || task.workPackage ? <p className="text-xs text-slate-500">{[task.room?.name, task.workPackage?.title].filter(Boolean).join(" · ")}</p> : null}
                {task.description ? <p className="text-slate-600">{task.description}</p> : null}
                {task.blockerNote ? <p className="rounded-lg bg-rose-50 px-2 py-1 text-rose-800">{task.blockerNote}</p> : null}
                <form action={updateRenovationTaskStatusAction.bind(null, project.id)} className="flex gap-1.5">
                  <input type="hidden" name="taskId" value={task.id} />
                  <select name="status" defaultValue={task.status} aria-label={`Status von ${task.title}`} className="min-h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs"><StatusOptions /></select>
                  <Button type="submit" size="sm" variant="ghost">OK</Button>
                </form>
              </article>
            ))}
          </section>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {project.rooms.length === 0 ? <Panel title="Räume"><Hint>Lege einen Raum mit Länge, Breite und Höhe an, dann entsteht der Grundriss.</Hint></Panel> : null}
          {project.rooms.map((room, index) => {
            const metric = metrics[index];
            return (
              <Panel key={room.id} title={room.name} action={<div className="flex items-center gap-2"><Badge>{renovationTaskStatusLabel(room.status)}</Badge><Button asChild size="sm" variant="secondary"><Link href={`/app/renovation/${project.id}/rooms/${room.id}`}>Öffnen</Link></Button></div>}>
                <FloorPlanSvg room={room} />
                {metric ? <p className="text-sm text-slate-600">{area(metric.floorAreaM2)} Boden · {area(metric.wallAreaM2)} Wand · {metric.paintLiters.toLocaleString("de-DE")} l Farbe</p> : <Hint>Für Flächen fehlen noch Maße.</Hint>}
              </Panel>
            );
          })}
        </div>
        <Panel title="Arbeitspakete" badge={project.workPackages.length}>
          {project.workPackages.length === 0 ? <Hint>Noch keine Arbeitspakete.</Hint> : null}
          {project.workPackages.map((workPackage) => <Row key={workPackage.id} title={workPackage.title} detail={[workPackage.room?.name ?? "Gesamtes Projekt", workPackage.description].filter(Boolean).join(" · ")} end={`${buildRenovationProgress(workPackage.tasks).percent} %`} />)}
        </Panel>
      </div>
    </div>
  );
}
