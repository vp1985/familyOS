import Link from "next/link";
import { GuestPreferences } from "@/components/relationships/guest-preferences";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField, TextareaField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { formatCents } from "@/lib/money";
import { getProjectDetail, projectInvolvedMemberIds } from "@/lib/projects";
import {
  addProjectGuestsAction,
  createProjectExpenseAction,
  createProjectSettlementPlanAction,
  settleProjectSettlementAction,
  updateProjectAction,
  updateProjectStatusAction,
  voidProjectExpenseAction,
} from "../actions";

function balanceText(netCents: number) {
  if (netCents > 0) return `bekommt noch ${formatCents(netCents)}`;
  if (netCents < 0) return `zahlt noch ${formatCents(Math.abs(netCents))}`;
  return "ausgeglichen";
}

function statusLabel(status: string) {
  if (status === "done") return "Abgeschlossen";
  if (status === "archived") return "Archiviert";
  return "Aktiv";
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { project, familyMembers, balance, settlementSuggestions, availableRelationshipContacts, guestPreferenceSummary } = await getProjectDetail(projectId);
  const participantIds = new Set(project.participants.map((participant) => participant.familyMemberId));
  const involvedIds = projectInvolvedMemberIds(project);
  const openSettlements = project.settlements.filter((settlement) => settlement.status === "open");
  const settledSettlements = project.settlements.filter((settlement) => settlement.status === "settled");
  const invitedIds = new Set(project.relationshipGuests.map((guest) => guest.contactId));
  const invitableContacts = availableRelationshipContacts.filter((contact) => !invitedIds.has(contact.id));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Projekt · ${statusLabel(project.status)}`}
        title={project.title}
        description={project.description}
        actions={(
          <>
            {project.status === "active" ? (
              <Drawer label="Ausgabe hinzufügen" title="Ausgabe hinzufügen">
                <form action={createProjectExpenseAction.bind(null, project.id)} className="grid gap-4">
                  <FormField label="Titel" name="title" placeholder="z. B. Eintritt" minLength={2} required />
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Betrag in €" name="amount" inputMode="decimal" placeholder="120,00" required />
                    <SelectField label="Bezahlt von" name="paidByMemberId" defaultValue="" required>
                      <option value="" disabled>Bitte wählen</option>
                      {project.participants.map(({ member }) => <option key={member.id} value={member.id}>{member.name}</option>)}
                    </SelectField>
                  </div>
                  <TextareaField label="Notiz (optional)" name="description" />
                  <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">Gleichmäßig aufteilen auf</legend>
                    {project.participants.map(({ id, member }) => (
                      <label key={id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <input name="shareMemberIds" value={member.id} type="checkbox" defaultChecked className="size-4" /> <MemberName member={member} />
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit">Ausgabe speichern</Button>
                </form>
              </Drawer>
            ) : null}
            <Drawer label="Bearbeiten" title="Projekt bearbeiten" variant="secondary">
              <form action={updateProjectAction.bind(null, project.id)} className="grid gap-4">
                <FormField label="Titel" name="title" defaultValue={project.title} minLength={2} required />
                <TextareaField label="Beschreibung (optional)" name="description" defaultValue={project.description ?? undefined} />
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-sm font-medium">Wer teilt sich die Ausgaben?</legend>
                  {familyMembers.map((member) => (
                    <label key={member.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                      {involvedIds.has(member.id) ? <input type="hidden" name="participantIds" value={member.id} /> : null}
                      <input name="participantIds" value={member.id} type="checkbox" defaultChecked={participantIds.has(member.id)} disabled={involvedIds.has(member.id)} className="size-4" />
                      <span><MemberName member={member} />{involvedIds.has(member.id) ? <span className="block text-xs text-slate-500">hat schon Ausgaben oder Abrechnungen</span> : null}</span>
                    </label>
                  ))}
                </fieldset>
                <Button type="submit">Projekt speichern</Button>
              </form>
            </Drawer>
            {project.status === "active"
              ? <form action={updateProjectStatusAction.bind(null, project.id, "done")}><Button type="submit" variant="secondary">Abschließen</Button></form>
              : <form action={updateProjectStatusAction.bind(null, project.id, "active")}><Button type="submit" variant="secondary">Wieder öffnen</Button></form>}
            {project.status !== "archived" ? <form action={updateProjectStatusAction.bind(null, project.id, "archived")}><Button type="submit" variant="ghost">Archivieren</Button></form> : null}
          </>
        )}
      />
      {project.planningEvent ? <Link href={`/app/planning/${project.planningEvent.id}`} className="inline-block text-sm font-semibold text-emerald-700 hover:underline">🗓️ Zur verknüpften Planung</Link> : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-4">
          <Panel title="Ausgaben" badge={project.expenses.filter((expense) => expense.status === "active").length}>
            {project.expenses.length === 0 ? <Hint>Noch keine Ausgaben.</Hint> : null}
            {project.expenses.map((expense) => (
              <Row
                key={expense.id}
                className={expense.status === "voided" ? "opacity-60" : undefined}
                title={expense.title}
                detail={<>Bezahlt von {expense.paidByMember.name} · aufgeteilt auf {expense.shares.map((share) => share.member.name).join(", ")}{expense.description ? ` · ${expense.description}` : ""}</>}
                end={(
                  <>
                    <strong>{formatCents(expense.amountCents)}</strong>
                    {expense.status === "voided"
                      ? <Badge>storniert</Badge>
                      : <form action={voidProjectExpenseAction.bind(null, project.id, expense.id)}><ConfirmButton question={`„${expense.title}“ stornieren?`}>Stornieren</ConfirmButton></form>}
                  </>
                )}
              />
            ))}
          </Panel>

          <Panel
            title="Gäste & Einkaufshinweise"
            action={invitableContacts.length > 0 ? (
              <Drawer label="Gäste einladen" title="Gäste einladen" size="sm" variant="secondary">
                <form action={addProjectGuestsAction.bind(null, project.id)} className="grid gap-2">
                  {invitableContacts.map((contact) => (
                    <label key={contact.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm"><input type="checkbox" name="contactIds" value={contact.id} className="size-4" /> {contact.name}</label>
                  ))}
                  <Button type="submit" className="mt-2">Einladen und Vorlieben anzeigen</Button>
                </form>
              </Drawer>
            ) : null}
          >
            {project.relationshipGuests.length === 0 ? <Hint>{availableRelationshipContacts.length === 0 ? "Kontakte mit Vorlieben legst du unter Beziehungen an." : "Noch niemand eingeladen."}</Hint> : null}
            <div className="flex flex-wrap gap-2">{project.relationshipGuests.map((guest) => <Badge key={guest.id}>{guest.contact.name}</Badge>)}</div>
            <GuestPreferences groups={guestPreferenceSummary} />
          </Panel>
        </div>

        <div className="grid gap-4">
          <Stat label="Gesamtausgaben" value={formatCents(balance.totalCents)} />
          <Panel title="Bilanz">
            {balance.rows.map((row) => (
              <Row key={row.familyMemberId} title={row.name} detail={`Bezahlt ${formatCents(row.paidCents)} · Anteil ${formatCents(row.owedShareCents)}`} end={<strong className={row.netCents > 0 ? "text-emerald-700" : row.netCents < 0 ? "text-rose-700" : "text-slate-500"}>{balanceText(row.netCents)}</strong>} />
            ))}
          </Panel>
          <Panel title="Abrechnung">
            {openSettlements.map((settlement) => (
              <Row
                key={settlement.id}
                className="bg-amber-50"
                title={`${settlement.fromMember.name} zahlt ${settlement.toMember.name} ${formatCents(settlement.amountCents)}`}
                end={<form action={settleProjectSettlementAction.bind(null, project.id, settlement.id)}><Button type="submit" size="sm" variant="secondary">Bezahlt markieren</Button></form>}
              />
            ))}
            {openSettlements.length === 0 && settlementSuggestions.length === 0 ? <Hint>Alles ausgeglichen.</Hint> : null}
            {openSettlements.length === 0 && settlementSuggestions.length > 0 ? (
              <>
                {settlementSuggestions.map((suggestion) => <Row key={`${suggestion.fromMemberId}-${suggestion.toMemberId}`} title={`${suggestion.fromName} zahlt ${suggestion.toName} ${formatCents(suggestion.amountCents)}`} />)}
                <form action={createProjectSettlementPlanAction.bind(null, project.id)}><Button type="submit" className="w-full">Ausgleich vorbereiten</Button></form>
              </>
            ) : null}
            {settledSettlements.map((settlement) => <p key={settlement.id} className="text-xs text-slate-500">✓ {settlement.fromMember.name} hat {settlement.toMember.name} {formatCents(settlement.amountCents)} bezahlt</p>)}
          </Panel>
        </div>
      </div>
    </div>
  );
}
