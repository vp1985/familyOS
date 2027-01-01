import Link from "next/link";
import { SchoolPanel } from "@/components/timetable/school-panel";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { MemberIcon, MemberName } from "@/components/ui/member-icon";
import { checklistProgressLabel, getKidsChecklistData } from "@/lib/checklists";
import { canDeleteChildLedgerEntry } from "@/lib/child-ledger";
import { getKidsMoneyData, moneyOccurrenceStatusLabel } from "@/lib/child-money";
import { getKidsConsequences } from "@/lib/consequences";
import { getKidsTaskData } from "@/lib/dashboard";
import { canChildCreateCashAccount, childCashAccountNameSuggestions, formatCents } from "@/lib/finances";
import { formatDue, formatInstant, formatWallDate } from "@/lib/local-time";
import { educationCategoryLabel, getKidsMediaData, mediaRestrictionStatusLabel, mediaRestrictionTypeLabel, mediaTypeLabel } from "@/lib/media-time";
import { getNextSchool } from "@/lib/timetable";
import { getWeekTrainings, trainingLabel } from "@/lib/trainings";
import { unlockModules } from "@/lib/unlock-modules";
import { createChildCashAccountAction, createChildLedgerEntryAction, deleteChildLedgerEntryAction, markKidsTaskDoneAction, toggleKidsChecklistItemAction } from "./actions";

type KidsTask = Awaited<ReturnType<typeof getKidsTaskData>>["view"]["children"][number]["tasks"][number];

function KidsTaskCard({ task }: { task: KidsTask }) {
  return (
    <article className="rounded-2xl bg-emerald-50 p-4">
      <h4 className="text-lg font-bold text-slate-950">{task.title}</h4>
      <p className="text-xs text-slate-600">{formatDue(task.dueAt)}</p>
      {task.subtasks && task.subtasks.length > 0 ? <ul className="mt-2 list-disc pl-5 text-sm text-slate-700">{task.subtasks.map((subtask, index) => <li key={index}>{subtask}</li>)}</ul> : null}
      {task.rewardLabels.length > 0 ? <p className="mt-2 text-sm font-semibold text-emerald-800">Dafür gibt es: {task.rewardLabels.join(" · ")}</p> : null}
      <form action={markKidsTaskDoneAction} className="mt-3">
        <input type="hidden" name="occurrenceId" value={task.id} />
        <Button type="submit" className="min-h-12 w-full text-base">Ich hab’s gemacht</Button>
      </form>
      <Link href={`/app/tasks/${task.id}/time`} className="mt-2 block rounded-xl py-2 text-center text-sm font-semibold text-emerald-800 hover:underline">{task.timerRunning ? "⏱ Zeit läuft – öffnen" : "⏱ Zeit messen"}</Link>
    </article>
  );
}

export default async function KidsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const [{ context, view }, moneyData, mediaData, checklistData, consequences, params] = await Promise.all([
    getKidsTaskData(), getKidsMoneyData(), getKidsMediaData(), getKidsChecklistData(), getKidsConsequences(), searchParams,
  ]);
  const isChild = context.childMemberId !== null;
  // Im Kinder-Modus der Eltern immer nur ein Kind zeigen, damit Geschwister am geteilten Tablet nichts Fremdes sehen.
  const child = view.children.find((entry) => entry.id === params.kind) ?? view.children[0];

  if (!child) {
    return <EmptyState title="Noch keine Kinderprofile" description="Ein Elternteil kann zuerst ein Profil anlegen." action={isChild ? undefined : <Button asChild><Link href="/app/family">Profile öffnen</Link></Button>} />;
  }

  const [[training], school] = await Promise.all([getWeekTrainings(context.family.id, child.id), getNextSchool(context.family.id, context.family.holidayState, child.id)]);
  const money = moneyData.children.find((entry) => entry.id === child.id);
  const accounts = money?.financeAccounts ?? [];
  const occurrences = money?.moneyOccurrences ?? [];
  const ledgerEntries = money?.childLedgerEntries ?? [];
  const bookableAccounts = accounts.filter((account) => account.childCanBook && ["CASH", "HOME_SAVINGS"].includes(account.kind));
  const ownCashCount = accounts.filter((account) => account.kind === "CASH" && account.childManaged).length;
  const mayCreateCashAccount = Boolean(money && canChildCreateCashAccount({
    childCanCreateCashAccounts: money.childCanCreateCashAccounts,
    childCashAccountLimit: money.childCashAccountLimit,
    existingChildManagedCashAccounts: ownCashCount,
  }));
  const media = mediaData.summaries.find((entry) => entry.childId === child.id);
  const checklists = checklistData.instances.filter((entry) => entry.assignedFamilyMemberId === child.id || entry.taskOccurrence?.familyMemberId === child.id);
  const ownConsequences = consequences.filter((entry) => entry.familyMemberId === child.id);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={isChild ? undefined : "Kinder-Modus"} title={<><MemberIcon icon={child.icon} fallback="⭐" /> {isChild ? `Hallo ${child.name}` : child.name}</>} actions={isChild && unlockModules(context.family).any ? <Button asChild><Link href="/app/unlock">🔓 Freischalten</Link></Button> : undefined} />
      {!isChild && view.children.length > 1 ? (
        <nav aria-label="Kind wählen" className="flex flex-wrap gap-2">
          {view.children.map((entry) => (
            <Button key={entry.id} asChild size="sm" variant={entry.id === child.id ? "primary" : "secondary"}>
              <Link href={`/app/kids?kind=${entry.id}`}><MemberName member={entry} fallback="⭐" /></Link>
            </Button>
          ))}
        </nav>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title="Meine Aufgaben heute" badge={child.tasks.length} bodyClassName="gap-3">
          {child.tasks.length === 0 ? <Hint>Heute nichts offen. Stark! 🎉</Hint> : null}
          {child.tasks.map((task) => <KidsTaskCard key={task.id} task={task} />)}
        </Panel>

        <div className="grid gap-4">
          <SchoolPanel entries={school} showNames={false} />
          {checklists.length > 0 ? (
            <Panel title="Meine Listen">
              {checklists.map((list) => (
                <div key={list.id}>
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold">{list.titleSnapshot}<Badge>{checklistProgressLabel(list.items)}</Badge></div>
                  {list.items.map((item) => (
                    <form key={item.id} action={toggleKidsChecklistItemAction}>
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="checked" value={item.checked ? "false" : "true"} />
                      <button type="submit" role="checkbox" aria-checked={item.checked} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50">
                        <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-md border text-sm ${item.checked ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300"}`}>{item.checked ? "✓" : ""}</span>
                        <span className={item.checked ? "text-slate-400 line-through" : "font-medium"}>{item.titleSnapshot}{item.quantityLabelSnapshot ? ` · ${item.quantityLabelSnapshot}` : ""}</span>
                      </button>
                    </form>
                  ))}
                </div>
              ))}
            </Panel>
          ) : null}

          {training ? <Panel title="Mein Training" action={<Link href="/app/training" className="text-sm font-semibold text-emerald-700 hover:underline">Kalender</Link>}><Row title="Diese Woche" end={<strong>{trainingLabel(training)}</strong>} /></Panel> : null}

          <Panel title="Meine Medienzeit">
            {!media || media.rules.length === 0 ? <Hint>Noch keine Medienzeit eingestellt.</Hint> : null}
            {media?.rules.map((rule) => (
              <Row
                key={rule.id}
                title={mediaTypeLabel(rule.mediaType)}
                end={[rule.minutesPerDay !== null ? `${rule.minutesPerDay} Min./Tag` : null, rule.minutesPerWeek !== null ? `${rule.minutesPerWeek} Min./Woche` : null].filter(Boolean).join(" · ") || "ohne Limit"}
              />
            ))}
            {media ? [...media.activeRestrictions, ...media.expiredRestrictions].map((restriction) => (
              <Row
                key={restriction.id}
                className="bg-indigo-50"
                title={restriction.restrictionType === "CONVERTED_TO_EDUCATION" ? restriction.childVisibleReasonLabel || "Fokuszeit" : `${mediaTypeLabel(restriction.mediaType)}: ${mediaRestrictionTypeLabel(restriction.restrictionType ?? "BLOCKED")}`}
                detail={restriction.restrictionType === "CONVERTED_TO_EDUCATION"
                  ? `Erst ${restriction.convertedToEducationMinutes ?? 0} Minuten ${educationCategoryLabel(restriction.educationCategoryKey)}, dann Medienzeit`
                  : media.expiredRestrictions.includes(restriction) ? mediaRestrictionStatusLabel("ENDED") : `bis ${formatInstant(restriction.endsAt)}`}
              />
            )) : null}
          </Panel>

          {ownConsequences.length > 0 ? (
            <Panel title="Meine Folgen">
              {ownConsequences.map((entry) => <Row key={entry.id} title={entry.title} detail={[entry.description, entry.endDate ? `bis ${formatWallDate(entry.endDate)}` : null].filter(Boolean).join(" · ")} />)}
            </Panel>
          ) : null}
        </div>

        <div className="grid gap-4">
          <Panel title="Mein Geld" action={mayCreateCashAccount ? (
            <Drawer label="Neue Spardose" title="Neue Spardose" size="sm" variant="secondary">
              <form action={createChildCashAccountAction} className="grid gap-4">
                <input type="hidden" name="childId" value={child.id} />
                <FormField label="Wofür sparst du?" name="name" placeholder="z. B. Fahrrad" list="cash-suggestions" minLength={2} required />
                <datalist id="cash-suggestions">{childCashAccountNameSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist>
                <p className="text-sm text-slate-500">{ownCashCount} von {money?.childCashAccountLimit} Spardosen angelegt.</p>
                <Button type="submit">Spardose anlegen</Button>
              </form>
            </Drawer>
          ) : null}>
            {accounts.length === 0 ? <Hint>Noch kein Konto.</Hint> : null}
            {accounts.map((account) => <Row key={account.id} title={account.name} end={<strong>{formatCents(account.balanceCents)}</strong>} />)}
            {occurrences.length > 0 ? <h4 className="pt-2 text-sm font-semibold">Diesen Monat</h4> : null}
            {occurrences.map((occurrence) => (
              <Row
                key={occurrence.id}
                title={occurrence.titleSnapshot}
                detail={`${moneyOccurrenceStatusLabel(occurrence.status)}${occurrence.destinationSnapshot ? ` · ${occurrence.destinationSnapshot}` : ""}`}
                end={formatCents(occurrence.rule.direction === "EXPENSE" ? -occurrence.amountCentsSnapshot : occurrence.amountCentsSnapshot)}
              />
            ))}
          </Panel>

          <Panel title="Mein Haushaltsbuch" action={(
            <Drawer label="Eintragen" title="Haushaltsbuch: neuer Eintrag" size="sm" variant="secondary">
              <form action={createChildLedgerEntryAction} className="grid gap-4">
                <input type="hidden" name="childId" value={child.id} />
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Art" name="direction" defaultValue="EXPENSE">
                    <option value="EXPENSE">Ausgabe</option>
                    <option value="INCOME">Einnahme</option>
                  </SelectField>
                  <FormField label="Betrag in €" name="amount" inputMode="decimal" placeholder="2,00" required />
                </div>
                <FormField label="Wofür?" name="title" placeholder="z. B. Eis" minLength={2} required />
                <SelectField label="Konto" name="financeAccountId" defaultValue="" hint="Mit Konto ändert sich auch der Kontostand. Das können nur Eltern rückgängig machen.">
                  <option value="">Nur aufschreiben</option>
                  {bookableAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                </SelectField>
                <FormField label="Kategorie (optional)" name="categoryLabel" placeholder="z. B. Süßes" />
                {isChild ? (
                  <SelectField label="Wer darf das sehen?" name="visibility" defaultValue="PARENT_VISIBLE" hint="Bei einem Konto sehen Eltern immer den Betrag, aber nicht wofür.">
                    <option value="PARENT_VISIBLE">Ich und meine Eltern</option>
                    <option value="CHILD_PRIVATE">Nur ich</option>
                  </SelectField>
                ) : <input type="hidden" name="visibility" value="PARENT_VISIBLE" />}
                <Button type="submit">Speichern</Button>
              </form>
            </Drawer>
          )}>
            <Row title="Saldo" end={<strong>{formatCents(moneyData.ledgerBalances.get(child.id) ?? 0)}</strong>} />
            {ledgerEntries.map((entry) => (
              <Row
                key={entry.id}
                title={entry.title}
                detail={[entry.account?.name, entry.categoryLabel, entry.visibility === "CHILD_PRIVATE" ? "nur für mich" : null].filter(Boolean).join(" · ")}
                end={(
                  <>
                    {formatCents(entry.direction === "EXPENSE" ? -entry.amountCents : entry.amountCents)}
                    {canDeleteChildLedgerEntry(entry, child.id) ? (
                      <form action={deleteChildLedgerEntryAction}>
                        <input type="hidden" name="entryId" value={entry.id} />
                        <input type="hidden" name="childId" value={child.id} />
                        <Button type="submit" size="sm" variant="ghost" aria-label={`${entry.title} löschen`}>×</Button>
                      </form>
                    ) : null}
                  </>
                )}
              />
            ))}
          </Panel>
        </div>
      </div>
    </div>
  );
}
