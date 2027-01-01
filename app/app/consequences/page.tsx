import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField, TextareaField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { getConsequenceFormData, getConsequencesPageData } from "@/lib/consequences";
import { formatWallDate, todayKey } from "@/lib/local-time";
import { createConsequenceAction, updateConsequenceAction, updateConsequenceStatusAction } from "./actions";

type Consequence = Awaited<ReturnType<typeof getConsequencesPageData>>["consequences"][number];

function period(consequence: Consequence) {
  const start = consequence.startDate ? `ab ${formatWallDate(consequence.startDate)}` : null;
  const end = consequence.endDate ? `bis ${formatWallDate(consequence.endDate)}` : "ohne festes Ende";
  return [start, end].filter(Boolean).join(" ");
}

type ConsequenceFormData = Awaited<ReturnType<typeof getConsequenceFormData>>;

function ConsequenceFields({ consequence, members, ruleEvents }: { consequence?: Consequence; members: ConsequenceFormData["members"]; ruleEvents: ConsequenceFormData["ruleEvents"] }) {
  const events = consequence ? ruleEvents.filter((event) => event.familyMemberId === consequence.familyMemberId) : ruleEvents;
  const linked = consequence?.ruleEvent;
  return (
    <>
      <FormField label="Titel" name="title" placeholder="z. B. Kein Tablet" defaultValue={consequence?.title} minLength={2} required />
      {consequence ? <input type="hidden" name="familyMemberId" value={consequence.familyMemberId} /> : <MemberSelect members={members} label="Für wen?" />}
      <SelectField label="Bezug zu einem Regelverstoß (optional)" name="ruleEventId" defaultValue={consequence?.ruleEventId ?? ""}>
        <option value="">Ohne Bezug</option>
        {linked && !events.some((event) => event.id === linked.id) ? <option value={linked.id}>{linked.rule.title}</option> : null}
        {events.map((event) => <option key={event.id} value={event.id}>{event.member.name}: {event.rule.title}</option>)}
      </SelectField>
      <TextareaField label="Beschreibung (optional)" name="description" placeholder="Was genau gilt?" defaultValue={consequence?.description ?? undefined} />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Start" name="startDate" type="date" defaultValue={consequence ? consequence.startDate.toISOString().slice(0, 10) : todayKey()} />
        <FormField label="Ende (optional)" name="endDate" type="date" defaultValue={consequence?.endDate?.toISOString().slice(0, 10)} />
      </div>
      <Button type="submit">Folge speichern</Button>
    </>
  );
}

export default async function ConsequencesPage() {
  const [{ consequences }, { members, ruleEvents }] = await Promise.all([getConsequencesPageData(), getConsequenceFormData()]);
  const active = consequences.filter((consequence) => consequence.status === "active");
  const closed = consequences.filter((consequence) => consequence.status !== "active");
  const today = todayKey();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Folgen"
        description="Was gilt gerade, für wen und bis wann?"
        actions={(
          <Drawer label="Folge anlegen" title="Folge anlegen" disabled={members.length === 0}>
            <form action={createConsequenceAction} className="grid gap-4"><ConsequenceFields members={members} ruleEvents={ruleEvents} /></form>
          </Drawer>
        )}
      />

      {active.length === 0 ? <EmptyState title="Keine aktive Folge" description="Gerade gilt nichts Besonderes." /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {active.map((consequence) => (
          <Panel key={consequence.id} title={consequence.title} action={consequence.endDate && consequence.endDate.toISOString().slice(0, 10) < today ? <Badge tone="amber">abgelaufen</Badge> : <Badge>aktiv</Badge>}>
            <p className="text-sm text-slate-600"><MemberName member={consequence.member} /> · {period(consequence)}</p>
            {consequence.description ? <p className="text-sm">{consequence.description}</p> : null}
            {consequence.ruleEvent ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Bezug: {consequence.ruleEvent.rule.title} · {consequence.ruleEvent.note}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Drawer label="Bearbeiten" title={`Folge für ${consequence.member.name}`} size="sm" variant="ghost" className="order-last">
                <form action={updateConsequenceAction.bind(null, consequence.id)} className="grid gap-4"><ConsequenceFields consequence={consequence} members={members} ruleEvents={ruleEvents} /></form>
              </Drawer>
              <form action={updateConsequenceStatusAction.bind(null, consequence.id, "done")}><Button type="submit" size="sm">Erledigt</Button></form>
              <form action={updateConsequenceStatusAction.bind(null, consequence.id, "cancelled")}><Button type="submit" size="sm" variant="secondary">Aufheben</Button></form>
            </div>
          </Panel>
        ))}
      </div>

      <Panel title="Abgeschlossen" badge={closed.length} bodyClassName="lg:grid-cols-2 xl:grid-cols-3">
        {closed.length === 0 ? <Hint>Noch nichts abgeschlossen.</Hint> : null}
        {closed.map((consequence) => <Row key={consequence.id} title={consequence.title} detail={`${consequence.member.name} · ${period(consequence)}`} end={<Badge>{consequence.status === "done" ? "erledigt" : "aufgehoben"}</Badge>} />)}
      </Panel>
    </div>
  );
}
