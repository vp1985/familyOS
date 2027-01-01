import Link from "next/link";
import {
  addPlanningGiftListsAction,
  addPlanningGuestsAction,
  checkPlanningChecklistItemAction,
  createPlanningChecklistAction,
  createPlanningCostProjectAction,
  createPlanningDocumentAction,
  createPlanningTaskAction,
  uncheckPlanningChecklistItemAction,
  updatePlanningAction,
  updatePlanningDocumentStatusAction,
  updatePlanningStatusAction,
  updatePlanningTaskAction,
} from "@/app/app/planning/actions";
import { GuestPreferences } from "@/components/relationships/guest-preferences";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Drawer } from "@/components/ui/drawer";
import { FormField, TextareaField } from "@/components/ui/form-field";
import { PageHeader, Stat } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { iconText } from "@/lib/avatars";
import { checklistKindLabel, checklistProgressLabel, checklistStatusLabel } from "@/lib/checklists";
import { formatCents } from "@/lib/money";
import {
  formatPlanningDateRange,
  getPlanningDetailData,
  planningDocumentStatusLabel,
  planningStatusLabel,
  planningTypeIcon,
  planningTypeLabel,
} from "@/lib/planning";
import { giftStatusLabel } from "@/lib/relationships";

function taskStatusLabel(status: string) {
  if (status === "in_progress") return "In Arbeit";
  if (status === "done") return "Wartet auf Bestätigung";
  if (status === "confirmed") return "Erledigt";
  if (status === "skipped") return "Übersprungen";
  return "Offen";
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default async function PlanningDetailPage({ params }: { params: Promise<{ planningId: string }> }) {
  const { planningId } = await params;
  const { plan, familyMembers, contacts, checklistTemplates, giftLists, guestPreferenceSummary, progress } = await getPlanningDetailData(planningId);
  const appointment = plan.calendarEvent;
  const selectedContactIds = new Set(plan.guests.map((guest) => guest.contactId));
  const selectedGiftListIds = new Set(plan.giftLists.map((link) => link.giftListId));
  const unselectedContacts = contacts.filter((contact) => !selectedContactIds.has(contact.id));
  const unselectedGiftLists = giftLists.filter((giftList) => !selectedGiftListIds.has(giftList.id));
  const projectTotalCents = plan.costProject?.expenses.reduce((total, expense) => total + expense.amountCents, 0) ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${planningTypeIcon(plan.type)} ${planningTypeLabel(plan.type)} · ${planningStatusLabel(plan.status)}`}
        title={appointment.title}
        description={<>{formatPlanningDateRange(appointment.startsAt, appointment.endsAt ?? appointment.startsAt)}{appointment.location ? ` · ${appointment.location}` : ""}{appointment.description ? <span className="block">{appointment.description}</span> : null}</>}
        actions={(
          <>
            <Button asChild variant="secondary"><Link href={`/app/calendar?week=${isoDate(appointment.startsAt)}&event=${appointment.id}`}>Im Kalender</Link></Button>
            {plan.costProject ? <Button asChild variant="secondary"><Link href={`/app/projects/${plan.costProject.id}`}>Kosten</Link></Button> : null}
            <Drawer label="Bearbeiten" title="Planung bearbeiten" variant="secondary">
              <form action={updatePlanningAction.bind(null, plan.id)} className="grid gap-4">
                <FormField label="Titel" name="title" defaultValue={appointment.title} minLength={2} required />
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Startdatum" name="startDate" type="date" defaultValue={isoDate(appointment.startsAt)} required />
                  <FormField label="Enddatum" name="endDate" type="date" defaultValue={isoDate(appointment.endsAt ?? appointment.startsAt)} required={plan.type === "VACATION"} />
                </div>
                <FormField label="Ort (optional)" name="location" defaultValue={appointment.location ?? undefined} />
                <TextareaField label="Beschreibung (optional)" name="description" defaultValue={appointment.description ?? undefined} />
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-sm font-medium">Zuständige</legend>
                  {familyMembers.map((member) => (
                    <label key={member.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                      <input type="checkbox" name="participantIds" value={member.id} defaultChecked={plan.members.some((entry) => entry.familyMemberId === member.id)} className="size-4" /> <MemberName member={member} />
                    </label>
                  ))}
                </fieldset>
                <Button type="submit">Planung speichern</Button>
              </form>
            </Drawer>
            {plan.status === "ACTIVE"
              ? <form action={updatePlanningStatusAction.bind(null, plan.id, "DONE")}><Button type="submit">Abschließen</Button></form>
              : <form action={updatePlanningStatusAction.bind(null, plan.id, "ACTIVE")}><Button type="submit">Wieder öffnen</Button></form>}
            {plan.status !== "ARCHIVED" ? <form action={updatePlanningStatusAction.bind(null, plan.id, "ARCHIVED")}><Button type="submit" variant="ghost">Archivieren</Button></form> : null}
          </>
        )}
      />

      <section className="grid grid-cols-3 gap-3">
        <Stat label="Aufgaben erledigt" value={`${progress.tasks.done}/${progress.tasks.total}`} />
        <Stat label="Listenpunkte" value={`${progress.checklistItems.done}/${progress.checklistItems.total}`} />
        <Stat label="Dokumente" value={`${progress.documents.done}/${progress.documents.total}`} />
      </section>

      <div className="gap-4 *:mb-4 *:break-inside-avoid lg:columns-2 2xl:columns-3">
      <Card>
        <CardHeader><CardTitle>Zuständige</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {plan.members.map(({ member }) => (
            <span key={member.id} className="rounded-full bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700"><MemberName member={member} /></span>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Gäste & Einkaufshinweise</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {plan.guests.length === 0 ? (
            <p className="text-sm text-slate-600">Noch keine Gäste verknüpft.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {plan.guests.map((guest) => <span key={guest.id} className="rounded-full bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700">{guest.contact.name}</span>)}
            </div>
          )}

          <GuestPreferences groups={guestPreferenceSummary} />
          {plan.guests.length > 0 && guestPreferenceSummary.length === 0 ? <p className="text-sm text-slate-500">Für diese Gäste sind noch keine Vorlieben oder Allergien gespeichert.</p> : null}

          {unselectedContacts.length > 0 ? (
            <details className="rounded-2xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">Gäste ergänzen</summary>
              <form action={addPlanningGuestsAction.bind(null, plan.id)} className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  {unselectedContacts.map((contact) => (
                    <label key={contact.id} className="flex min-h-11 items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                      <input type="checkbox" name="contactIds" value={contact.id} className="h-5 w-5 rounded border-slate-300" /> {contact.name}
                    </label>
                  ))}
                </div>
                <Button type="submit" className="w-full">Gäste übernehmen</Button>
              </form>
            </details>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Aufgaben & Zuständigkeiten</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {plan.taskOccurrences.length === 0 ? <EmptyState title="Noch keine Aufgaben" description="Lege konkrete Vorbereitungen mit einer zuständigen Person an." /> : (
            <div className="grid gap-2">
              {plan.taskOccurrences.map((task) => (
                <div key={task.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3 py-3">
                  <div className="min-w-0">
                    <p className={task.status === "confirmed" ? "font-semibold text-slate-400 line-through" : "font-semibold text-slate-950"}>{task.titleSnapshot}</p>
                    <p className="mt-1 text-xs text-slate-500"><MemberName member={task.member} /> · {task.dueAt ? formatPlanningDateRange(task.dueAt, task.dueAt) : "ohne Datum"} · {taskStatusLabel(task.status)}</p>
                  </div>
                  {task.status === "open" ? (
                    <form action={updatePlanningTaskAction.bind(null, plan.id, task.id, "in_progress")}><Button type="submit" size="sm" variant="secondary">Starten</Button></form>
                  ) : task.status === "in_progress" || task.status === "done" ? (
                    <form action={updatePlanningTaskAction.bind(null, plan.id, task.id, "confirmed")}><Button type="submit" size="sm">Erledigt</Button></form>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <details className="rounded-2xl border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">Aufgabe hinzufügen</summary>
            <form action={createPlanningTaskAction.bind(null, plan.id)} className="mt-3 space-y-3">
              <FormField label="Aufgabe" name="title" placeholder="z. B. Unterkunft buchen" required />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-slate-800" htmlFor="task-familyMemberId">
                  Zuständig
                  <select id="task-familyMemberId" name="familyMemberId" required className="min-h-11 rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950">
                    <option value="">Bitte wählen</option>
                    {plan.members.map(({ member }) => <option key={member.id} value={member.id}>{iconText(member.icon) ?? "👤"} {member.name}</option>)}
                  </select>
                </label>
                <FormField label="Fällig am" name="dueDate" type="date" defaultValue={isoDate(appointment.startsAt)} required />
              </div>
              <Button type="submit" className="w-full">Aufgabe anlegen</Button>
            </form>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Checklisten & Packlisten</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {plan.checklistInstances.length === 0 ? <EmptyState title="Noch keine Liste" description="Starte eine bestehende Vorlage für diese Planung." /> : (
            plan.checklistInstances.map((instance) => (
              <div key={instance.id} className="rounded-2xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-950">{instance.titleSnapshot}</p>
                    <p className="mt-1 text-xs text-slate-500">{checklistKindLabel(instance.kindSnapshot)} · {instance.assignedMember?.name ?? "Familie"} · {checklistProgressLabel(instance.items)} · {checklistStatusLabel(instance.status)}</p>
                  </div>
                </div>
                <div className="mt-3 grid gap-2">
                  {instance.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                      <div className="min-w-0">
                        <p className={item.checked ? "font-medium text-slate-400 line-through" : "font-medium text-slate-800"}>{item.titleSnapshot}{item.quantityLabelSnapshot ? ` · ${item.quantityLabelSnapshot}` : ""}</p>
                        {item.noteSnapshot ? <p className="text-xs text-slate-500">{item.noteSnapshot}</p> : null}
                      </div>
                      <form action={(item.checked ? uncheckPlanningChecklistItemAction : checkPlanningChecklistItemAction).bind(null, plan.id, item.id)}>
                        <Button type="submit" size="sm" variant="secondary" aria-label={`${item.titleSnapshot} ${item.checked ? "wieder öffnen" : "abhaken"}`}>{item.checked ? "↩" : "✓"}</Button>
                      </form>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}

          {checklistTemplates.length > 0 ? (
            <details className="rounded-2xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">Weitere Liste starten</summary>
              <form action={createPlanningChecklistAction.bind(null, plan.id)} className="mt-3 space-y-3">
                <label className="grid gap-2 text-sm font-medium text-slate-800" htmlFor="templateId">
                  Vorlage
                  <select id="templateId" name="templateId" required className="min-h-11 rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950">
                    <option value="">Bitte wählen</option>
                    {checklistTemplates.map((template) => <option key={template.id} value={template.id}>{checklistKindLabel(template.kind)}: {template.title}</option>)}
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-slate-800" htmlFor="checklist-familyMemberId">
                  Zuständig optional
                  <select id="checklist-familyMemberId" name="familyMemberId" className="min-h-11 rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950">
                    <option value="">Familie</option>
                    {plan.members.map(({ member }) => <option key={member.id} value={member.id}>{iconText(member.icon) ?? "👤"} {member.name}</option>)}
                  </select>
                </label>
                <Button type="submit" className="w-full">Liste starten</Button>
              </form>
            </details>
          ) : <Link href="/app/checklists" className="block rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">Eigene Listenvorlage anlegen →</Link>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Dokumente</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">Reisepässe, Tickets, Buchungen oder andere Nachweise mit klarer Zuständigkeit.</p>
          {plan.documents.length > 0 ? (
            <div className="grid gap-2">
              {plan.documents.map((document) => (
                <div key={document.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3 py-3">
                  <div className="min-w-0">
                    <p className={document.status === "READY" ? "font-semibold text-slate-400 line-through" : "font-semibold text-slate-950"}>{document.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{document.responsibleMember?.name ?? "Familie"} · {planningDocumentStatusLabel(document.status)}{document.note ? ` · ${document.note}` : ""}</p>
                  </div>
                  <form action={updatePlanningDocumentStatusAction.bind(null, plan.id, document.id, document.status === "READY" ? "OPEN" : "READY")}>
                    <Button type="submit" size="sm" variant="secondary" aria-label={`${document.title} ${document.status === "READY" ? "wieder öffnen" : "bereit"}`}>{document.status === "READY" ? "↩" : "✓"}</Button>
                  </form>
                </div>
              ))}
            </div>
          ) : null}
          <details className="rounded-2xl border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">Dokument hinzufügen</summary>
            <form action={createPlanningDocumentAction.bind(null, plan.id)} className="mt-3 space-y-3">
              <FormField label="Dokument / Nachweis" name="title" placeholder="z. B. Reisepässe prüfen" required />
              <label className="grid gap-2 text-sm font-medium text-slate-800" htmlFor="document-familyMemberId">
                Zuständig optional
                <select id="document-familyMemberId" name="familyMemberId" className="min-h-11 rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950">
                  <option value="">Familie</option>
                  {plan.members.map(({ member }) => <option key={member.id} value={member.id}>{iconText(member.icon) ?? "👤"} {member.name}</option>)}
                </select>
              </label>
              <FormField label="Notiz optional" name="note" placeholder="z. B. noch mindestens 6 Monate gültig" />
              <Button type="submit" className="w-full">Dokument aufnehmen</Button>
            </form>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Geschenklisten</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {plan.giftLists.length === 0 ? <p className="text-sm text-slate-600">Noch keine Geschenkliste verknüpft.</p> : (
            <div className="grid gap-2">
              {plan.giftLists.map(({ id, giftList }) => (
                <div key={id} className="rounded-2xl bg-violet-50 px-3 py-3 text-sm text-violet-950">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{giftList.title}</p>
                      <p className="mt-1 text-xs text-violet-700">{giftList.contact.name} · {giftList.giftIdeas.length} Ideen</p>
                    </div>
                    <Link href={`/app/relationships#gift-list-${giftList.id}`} className="shrink-0 text-xs font-semibold text-violet-700">Verwalten →</Link>
                  </div>
                  {giftList.giftIdeas.length > 0 ? (
                    <div className="mt-3 grid gap-2">
                      {giftList.giftIdeas.map((idea) => (
                        <div key={idea.id} className="rounded-xl bg-white px-3 py-2">
                          <div className="flex items-start justify-between gap-3">
                            <p className="font-medium text-slate-900">{idea.url ? <a href={idea.url} target="_blank" rel="noreferrer" className="underline decoration-violet-300 underline-offset-2">{idea.title}</a> : idea.title}</p>
                            <span className="shrink-0 text-xs font-semibold text-violet-700">{giftStatusLabel(idea.status)}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">Priorität {idea.priority}{idea.estimatedPriceCents !== null ? ` · ${formatCents(idea.estimatedPriceCents)}` : ""}</p>
                          {idea.notes ? <p className="mt-1 text-xs text-slate-600">{idea.notes}</p> : null}
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-3 text-xs text-violet-700">Noch keine Geschenkideen.</p>}
                </div>
              ))}
            </div>
          )}
          {unselectedGiftLists.length > 0 ? (
            <details className="rounded-2xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">Geschenklisten verknüpfen</summary>
              <form action={addPlanningGiftListsAction.bind(null, plan.id)} className="mt-3 space-y-3">
                <div className="grid gap-2">
                  {unselectedGiftLists.map((giftList) => (
                    <label key={giftList.id} className="flex min-h-11 items-center gap-3 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                      <input type="checkbox" name="giftListIds" value={giftList.id} className="h-5 w-5 rounded border-violet-300" /> {giftList.title} · {giftList.contact.name}
                    </label>
                  ))}
                </div>
                <Button type="submit" className="w-full">Verknüpfen</Button>
              </form>
            </details>
          ) : null}
          <Link href="/app/relationships" className="block text-sm font-semibold text-emerald-700">Geschenklisten unter Beziehungen verwalten →</Link>
        </CardContent>
      </Card>

      <Card id="cost-project">
        <CardHeader><CardTitle>Kostenprojekt</CardTitle></CardHeader>
        <CardContent>
          {plan.costProject ? (
            <Link href={`/app/projects/${plan.costProject.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm">
              <span><span className="block font-semibold text-emerald-950">{plan.costProject.title}</span><span className="text-emerald-700">Gemeinsame Ausgaben, Aufteilung und Abrechnung</span></span>
              <span className="shrink-0 font-bold text-emerald-950">{formatCents(projectTotalCents)}</span>
            </Link>
          ) : (
            <form action={createPlanningCostProjectAction.bind(null, plan.id)} className="space-y-3">
              <p className="text-sm text-slate-600">Lege das verknüpfte Projekt nachträglich an. Zuständige und Gäste werden übernommen.</p>
              <Button type="submit" className="w-full">Kostenprojekt anlegen</Button>
            </form>
          )}
        </CardContent>
      </Card>

      </div>
    </div>
  );
}
