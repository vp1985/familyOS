import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { checklistKindLabel, checklistProgressLabel, getChecklistsPageData } from "@/lib/checklists";
import { archiveChecklistInstanceAction, checkChecklistItemAction, createChecklistInstanceAction, createChecklistTemplateAction, deactivateChecklistTemplateAction, importChecklistCatalogTemplateAction, uncheckChecklistItemAction, updateChecklistTemplateAction } from "./actions";

type Template = Awaited<ReturnType<typeof getChecklistsPageData>>["templates"][number];

function TemplateFields({ template }: { template?: Template }) {
  const items = template?.items ?? [];
  return (
    <>
      <FormField label="Titel" name="title" placeholder="z. B. Schwimmbad" defaultValue={template?.title} minLength={2} required />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Kategorie" name="category" defaultValue={template?.category ?? "Alltag"} required />
        <SelectField label="Typ" name="kind" defaultValue={template?.kind ?? "PACKING"}>
          <option value="GENERAL">Checkliste</option>
          <option value="PACKING">Packliste</option>
        </SelectField>
      </div>
      <TextareaField label="Beschreibung (optional)" name="description" rows={2} defaultValue={template?.description ?? undefined} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Punkte</legend>
        {template ? <Hint>Leere Punkte fallen weg. Schon gestartete Listen bleiben unverändert.</Hint> : null}
        {Array.from({ length: Math.max(10, items.length + 5) }, (_, index) => (
          <div key={index} className="grid grid-cols-[2fr_1fr] gap-2">
            <FormField label={`Punkt ${index + 1}`} name="itemTitle" defaultValue={items[index]?.title} required={!template && index === 0} />
            <FormField label="Menge" name="quantityLabel" defaultValue={items[index]?.quantityLabel ?? undefined} />
            <input type="hidden" name="itemNote" value={items[index]?.note ?? ""} />
          </div>
        ))}
      </fieldset>
      <Button type="submit">Vorlage speichern</Button>
    </>
  );
}

export default async function ChecklistsPage() {
  const { context, templates, instances, members, tasks, catalog } = await getChecklistsPageData();
  const { canManage } = context;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Listen"
        description="Packlisten und Checklisten zum Abhaken."
        actions={canManage ? (
          <>
            <Drawer label="Liste starten" title="Liste aus Vorlage starten" disabled={templates.length === 0}>
              <form action={createChecklistInstanceAction} className="grid gap-4">
                <SelectField label="Vorlage" name="templateId" defaultValue="" required>
                  <option value="" disabled>Bitte wählen</option>
                  {templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}
                </SelectField>
                <MemberSelect members={members} name="assignedFamilyMemberId" label="Für wen" emptyLabel="Ganze Familie / wie Aufgabe" />
                <SelectField label="Aufgabe (optional)" name="taskOccurrenceId" defaultValue="">
                  <option value="">Ohne Aufgabe</option>
                  {tasks.map((task) => <option key={task.id} value={task.id}>{task.titleSnapshot} · {task.member.name}</option>)}
                </SelectField>
                <Button type="submit">Liste starten</Button>
              </form>
            </Drawer>
            <Drawer label="Eigene Vorlage" title="Eigene Vorlage anlegen" variant="secondary">
              <form action={createChecklistTemplateAction} className="grid gap-4"><TemplateFields /></form>
            </Drawer>
            <Drawer label="Vorlagenkatalog" title="Fertige Vorlagen übernehmen" variant="secondary">
              <div className="grid gap-3">
                {catalog.map((preset) => (
                  <form key={preset.id} action={importChecklistCatalogTemplateAction} className="grid gap-2 rounded-2xl bg-slate-50 p-3 text-sm">
                    <input type="hidden" name="catalogId" value={preset.id} />
                    <p className="font-semibold">{preset.title}</p>
                    <p className="text-slate-600">{preset.description}</p>
                    <details className="text-slate-600">
                      <summary className="cursor-pointer font-medium">{preset.items.length} Punkte ansehen</summary>
                      <ul className="mt-1 list-disc pl-4">{preset.items.map((item) => <li key={item.title}>{item.title}{item.quantityLabel ? ` · ${item.quantityLabel}` : ""}</li>)}</ul>
                    </details>
                    <Button type="submit" size="sm" variant="secondary" className="justify-self-start">Übernehmen</Button>
                  </form>
                ))}
              </div>
            </Drawer>
          </>
        ) : null}
      />

      {instances.length === 0 ? <EmptyState title="Keine aktive Liste" description={canManage ? "Übernimm eine fertige Vorlage und starte daraus eine Liste." : "Gerade gibt es nichts abzuhaken."} /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {instances.map((instance) => (
          <Panel
            key={instance.id}
            title={instance.titleSnapshot}
            action={<div className="flex items-center gap-1"><Badge tone={instance.status === "DONE" ? "green" : "slate"}>{checklistProgressLabel(instance.items)}</Badge>{canManage ? <form action={archiveChecklistInstanceAction.bind(null, instance.id)}><Button type="submit" size="sm" variant="ghost">Archivieren</Button></form> : null}</div>}
            bodyClassName="gap-1"
          >
            <p className="text-xs text-slate-500">{instance.assignedMember?.name ?? "Familie"}{instance.taskOccurrence ? ` · Aufgabe: ${instance.taskOccurrence.titleSnapshot}` : ""}</p>
            {instance.items.map((item) => (
              <form key={item.id} action={item.checked ? uncheckChecklistItemAction.bind(null, item.id) : checkChecklistItemAction.bind(null, item.id)}>
                <button type="submit" role="checkbox" aria-checked={item.checked} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50 lg:py-1.5">
                  <span aria-hidden="true" className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border text-xs ${item.checked ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"}`}>{item.checked ? "✓" : ""}</span>
                  <span className={item.checked ? "text-slate-400 line-through" : "font-medium text-slate-950"}>
                    {item.titleSnapshot}{item.quantityLabelSnapshot ? ` · ${item.quantityLabelSnapshot}` : ""}
                    {item.noteSnapshot ? <span className="block text-xs font-normal text-slate-500">{item.noteSnapshot}</span> : null}
                  </span>
                </button>
              </form>
            ))}
          </Panel>
        ))}
      </div>

      {canManage ? (
        <Panel title="Vorlagen" badge={templates.length} bodyClassName="lg:grid-cols-2 xl:grid-cols-3">
          {templates.length === 0 ? <Hint>Noch keine Vorlage. Der Katalog hat Listen für Schule, Urlaub und Ausflüge.</Hint> : null}
          {templates.map((template) => (
            <Row key={template.id} title={template.title} detail={`${checklistKindLabel(template.kind)} · ${template.category} · ${template.items.length} Punkte`} end={<><Drawer label="Bearbeiten" title="Vorlage bearbeiten" size="sm" variant="ghost"><form action={updateChecklistTemplateAction.bind(null, template.id)} className="grid gap-4"><TemplateFields template={template} /></form></Drawer><form action={deactivateChecklistTemplateAction.bind(null, template.id)}><ConfirmButton question={`Vorlage „${template.title}“ entfernen? Gestartete Listen bleiben.`}>Entfernen</ConfirmButton></form></>} />
          ))}
        </Panel>
      ) : null}
    </div>
  );
}
