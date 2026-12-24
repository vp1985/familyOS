import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { Badge, PageHeader, Panel } from "@/components/ui/page";
import { formatInstant } from "@/lib/local-time";
import {
  getRuleTemplateAgeGroups,
  getRuleTemplateCategories,
  getRuleTemplatesForSelection,
  groupRuleTemplatesByCategory,
  isRuleTemplateAgeGroup,
  type RuleTemplateAgeGroupId,
} from "@/lib/rule-templates";
import { getRulesPageData } from "@/lib/rules";
import { createRuleAction, createRuleEventAction, deleteRuleEventAction, importRuleTemplatesAction, toggleRuleAction, updateRuleAction } from "./actions";

type PageData = Awaited<ReturnType<typeof getRulesPageData>>;

function categoryLabel(category: string) {
  return getRuleTemplateCategories().find((item) => item.id === category)?.label ?? category;
}

function RuleFields({ rule }: { rule?: PageData["rules"][number] }) {
  const categories = getRuleTemplateCategories();
  return (
    <>
      <FormField label="Titel" name="title" placeholder="z. B. Handyzeit" defaultValue={rule?.title} minLength={2} required />
      <SelectField label="Kategorie" name="category" defaultValue={rule?.category ?? ""} required>
        <option value="" disabled>Bitte wählen</option>
        {rule && !categories.some((category) => category.id === rule.category) ? <option value={rule.category}>{rule.category}</option> : null}
        {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
      </SelectField>
      <TextareaField label="Beschreibung (optional)" name="description" placeholder="Was genau gilt?" defaultValue={rule?.description ?? undefined} />
      <Button type="submit">Regel speichern</Button>
    </>
  );
}

function RuleCard({ rule, members, canManage }: { rule: PageData["rules"][number]; members: PageData["members"]; canManage: boolean }) {
  return (
    <Panel title={rule.title} action={<div className="flex gap-1"><Badge tone="green">{categoryLabel(rule.category)}</Badge>{rule.isActive ? null : <Badge>inaktiv</Badge>}</div>} className={rule.isActive ? undefined : "opacity-70"}>
      {rule.description ? <p className="text-sm text-slate-600">{rule.description}</p> : null}
      {rule.events.length > 0 ? (
        <ul className="grid gap-1 rounded-xl bg-slate-50 px-3 py-2 text-sm">
          {rule.events.map((event) => (
            <li key={event.id} className="flex items-start justify-between gap-2">
              <span><strong>{event.member.name}</strong>: {event.note} <span className="text-xs text-slate-500">({formatInstant(event.occurredAt, { dateStyle: "short" })})</span></span>
              {canManage ? <form action={deleteRuleEventAction.bind(null, event.id)}><ConfirmButton question={`Verstoß von ${event.member.name} löschen?`} aria-label={`Verstoß von ${event.member.name} löschen`}>×</ConfirmButton></form> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Drawer label="Verstoß festhalten" title={`Verstoß: ${rule.title}`} size="sm" variant="secondary" disabled={members.length === 0}>
            <form action={createRuleEventAction.bind(null, rule.id)} className="grid gap-4">
              <MemberSelect members={members} label="Wer?" />
              <TextareaField label="Was ist passiert?" name="note" placeholder="z. B. Tablet länger genutzt als vereinbart" required />
              <Button type="submit">Speichern</Button>
            </form>
          </Drawer>
          <Drawer label="Bearbeiten" title="Regel bearbeiten" size="sm" variant="ghost">
            <form action={updateRuleAction.bind(null, rule.id)} className="grid gap-4"><RuleFields rule={rule} /></form>
          </Drawer>
          <form action={toggleRuleAction.bind(null, rule.id, !rule.isActive)}><Button type="submit" size="sm" variant="ghost">{rule.isActive ? "Deaktivieren" : "Aktivieren"}</Button></form>
        </div>
      ) : null}
    </Panel>
  );
}

function RuleSetImport({ ageGroup, open }: { ageGroup: RuleTemplateAgeGroupId; open: boolean }) {
  const templateGroups = groupRuleTemplatesByCategory(getRuleTemplatesForSelection({ ageGroup }));
  return (
    <details open={open} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:rounded-2xl">
      <summary className="cursor-pointer text-base font-semibold">Regel-Set übernehmen</summary>
      <form action="/app/rules" className="mt-3 flex max-w-md items-end gap-2">
        <div className="flex-1">
          <SelectField label="Altersgruppe" name="ageGroup" defaultValue={ageGroup}>
            {getRuleTemplateAgeGroups().map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
          </SelectField>
        </div>
        <Button type="submit" variant="secondary">Anzeigen</Button>
      </form>
      <form action={importRuleTemplatesAction} className="mt-4 grid gap-4">
        <input type="hidden" name="ageGroup" value={ageGroup} />
        <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {templateGroups.map((group) => (
            <fieldset key={group.category.id} className="grid min-w-0 gap-2 rounded-2xl bg-slate-50 p-3">
              <legend className="sr-only">{group.category.label}</legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold" aria-hidden="true">{group.category.label}</p>
                <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <input type="checkbox" name="category" value={group.category.id} className="size-4" /> Ganze Kategorie übernehmen
                </label>
              </div>
              {group.templates.map((template) => (
                <label key={template.id} className="flex gap-3 rounded-xl bg-white px-3 py-2 text-sm">
                  <input type="checkbox" name="templateId" value={template.id} className="mt-0.5 size-4 shrink-0" />
                  <span><span className="block font-semibold">{template.title}</span><span className="block text-xs text-slate-500">{template.description}</span></span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <Button type="submit" className="justify-self-start">Ausgewählte Regeln übernehmen</Button>
      </form>
    </details>
  );
}

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ ageGroup?: string }> }) {
  const [{ context, rules, members }, params] = await Promise.all([getRulesPageData(), searchParams]);
  const { canManage } = context;
  const ageGroup: RuleTemplateAgeGroupId = params.ageGroup && isRuleTemplateAgeGroup(params.ageGroup) ? params.ageGroup : "6-8";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Regeln"
        description="Was gilt bei uns?"
        actions={canManage ? (
          <Drawer label="Regel anlegen" title="Regel anlegen">
            <form action={createRuleAction} className="grid gap-4"><RuleFields /></form>
          </Drawer>
        ) : null}
      />
      {rules.length === 0 ? <EmptyState title="Noch keine Regeln" description={canManage ? "Lege eine Regel an oder übernimm unten ein Regel-Set." : "Hier stehen später eure Familienregeln."} /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {rules.map((rule) => <RuleCard key={rule.id} rule={rule} members={members} canManage={canManage} />)}
      </div>
      {canManage ? <RuleSetImport ageGroup={ageGroup} open={rules.length === 0 || params.ageGroup !== undefined} /> : null}
    </div>
  );
}
