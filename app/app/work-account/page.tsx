import Link from "next/link";
import { TimeReviewActions } from "@/components/tasks/time-review";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { requireFamilyActor } from "@/lib/family-context";
import { formatInstant } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { describeTimeEntry } from "@/lib/task-time-store";
import { getWorkAccountData, payoutMethodLabel } from "@/lib/work-account";
import { decidePayoutAction, requestPayoutAction } from "./actions";

const payoutLabels: Record<string, string> = { PENDING: "beantragt", APPROVED: "genehmigt", PAID: "ausgezahlt", REJECTED: "abgelehnt", CANCELLED: "zurückgezogen" };
const PATH = "/app/work-account";

export default async function WorkAccountPage() {
  const actor = await requireFamilyActor();
  const { accounts, active, pending, returned, openPayouts, closedPayouts } = await getWorkAccountData(actor);
  const canManage = actor.childMemberId === null;

  const timeRow = (entry: (typeof pending)[number]) => {
    const { workedMs, amountCents } = describeTimeEntry(entry);
    const minutes = Math.round(workedMs / 60_000);
    return (
      <div key={entry.id} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/app/tasks/${entry.taskOccurrence.id}/time`} className="font-semibold break-words hover:underline">{entry.taskOccurrence.titleSnapshot}</Link>
            <p className="text-xs text-slate-500">{canManage ? `${entry.child.name} · ` : ""}{formatInstant(entry.startedAt)} · {minutes} Min.{entry.expectedChildDurationMinutes ? ` (geschätzt ${entry.expectedChildDurationMinutes})` : ""}</p>
            {entry.reviewReason ? <p className="mt-1 text-xs text-amber-800">{entry.reviewReason}</p> : null}
            {entry.completionReason ? <p className="mt-1 text-xs text-slate-600">{entry.completionReason}</p> : null}
          </div>
          <strong className="shrink-0">{entry.payMode === "NONE" ? "unbezahlt" : formatCents(amountCents)}</strong>
        </div>
        <TimeReviewActions entry={{ ...entry, workedMinutes: minutes }} canManage={canManage} path={PATH} />
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Arbeitskonto"
        description={canManage ? "Lohn aus freigegebenen Aufgabenzeiten, getrennt von den Kinderkonten." : "Dein Lohn aus bezahlten Aufgaben."}
        actions={accounts.length > 0 ? (
          <>
            <Drawer label={canManage ? "Auszahlung anlegen" : "Auszahlung beantragen"} title={canManage ? "Auszahlung anlegen" : "Auszahlung beantragen"}>
              <form action={requestPayoutAction} className="grid gap-4">
                {canManage ? (
                  <SelectField label="Kind" name="childId" defaultValue={accounts[0].child.id}>
                    {accounts.map((account) => <option key={account.child.id} value={account.child.id}>{account.child.name} ({formatCents(account.availableCents)} verfügbar)</option>)}
                  </SelectField>
                ) : <p className="text-sm text-slate-600">Verfügbar: <strong>{formatCents(accounts[0].availableCents)}</strong></p>}
                <SelectField label="Wie?" name="method" defaultValue="CASH" hint="Bar geht nur in Schritten von 10 €. Bankdaten werden nicht gespeichert.">
                  <option value="CASH">Bar</option>
                  <option value="TRANSFER">Überweisung</option>
                </SelectField>
                <FormField label="Betrag in €" name="amount" inputMode="decimal" placeholder="10,00" required />
                <FormField label="Notiz (optional)" name="note" />
                <Button type="submit">Speichern</Button>
              </form>
            </Drawer>
            {canManage ? <Button asChild variant="secondary"><Link href="/app/work-account/timemark">Aus TimeMark übernehmen</Link></Button> : null}
          </>
        ) : null}
      />

      {accounts.length === 0 ? <Hint>Noch keine Kinderprofile vorhanden.</Hint> : null}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {accounts.map((account) => (
          <Stat
            key={account.child.id}
            label={canManage ? account.child.name : "Verfügbar"}
            value={formatCents(account.availableCents)}
            tone={account.availableCents < 0 ? "red" : undefined}
            helper={account.reservedCents > 0 ? `${formatCents(account.balanceCents)} Guthaben, ${formatCents(account.reservedCents)} für Auszahlungen` : "verfügbar"}
          />
        ))}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={canManage ? "Zeiten prüfen" : "Meine Zeiten"} badge={pending.length + returned.length}>
          {active.map((entry) => <Row key={entry.id} className="bg-emerald-50" title={entry.taskOccurrence.titleSnapshot} detail={`${canManage ? `${entry.child.name} · ` : ""}${entry.status === "PAUSED" ? "Pause" : "läuft"} seit ${formatInstant(entry.startedAt)}`} end={<Button asChild size="sm" variant="secondary"><Link href={`/app/tasks/${entry.taskOccurrence.id}/time`}>Öffnen</Link></Button>} />)}
          {pending.length + returned.length + active.length === 0 ? <Hint>{canManage ? "Nichts zu prüfen." : "Keine offenen Zeiten."}</Hint> : null}
          {pending.map(timeRow)}
          {returned.length > 0 ? <h4 className="pt-2 text-sm font-semibold">Zur Korrektur zurückgegeben</h4> : null}
          {returned.map(timeRow)}
        </Panel>

        <Panel title="Auszahlungen" badge={openPayouts.length}>
          {openPayouts.length === 0 ? <Hint>Keine offenen Anträge.</Hint> : null}
          {openPayouts.map((request) => (
            <div key={request.id} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm">
              <div className="flex justify-between gap-3">
                <div><strong>{canManage ? request.child.name : payoutMethodLabel(request.method)}</strong><p className="text-xs text-slate-500">{[payoutMethodLabel(request.method), formatInstant(request.requestedAt), request.note].filter(Boolean).join(" · ")}</p></div>
                <div className="grid justify-items-end gap-1"><strong>{formatCents(request.amountCents)}</strong><Badge tone={request.status === "APPROVED" ? "green" : "amber"}>{payoutLabels[request.status]}</Badge></div>
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                {canManage ? <form action={decidePayoutAction.bind(null, request.id, "PAY")}><Button type="submit" size="sm">Ausgezahlt</Button></form> : null}
                {canManage && request.status === "PENDING" ? <form action={decidePayoutAction.bind(null, request.id, "APPROVE")}><Button type="submit" size="sm" variant="secondary">Genehmigen</Button></form> : null}
                {canManage ? (
                  <Drawer label="Ablehnen" title="Auszahlung ablehnen" size="sm" variant="ghost">
                    <form action={decidePayoutAction.bind(null, request.id, "REJECT")} className="grid gap-4">
                      <FormField label="Grund" name="reason" minLength={3} required />
                      <Button type="submit" variant="danger">Auszahlung ablehnen</Button>
                    </form>
                  </Drawer>
                ) : null}
                {!canManage && request.status === "PENDING" ? <form action={decidePayoutAction.bind(null, request.id, "CANCEL")}><Button type="submit" size="sm" variant="ghost">Zurückziehen</Button></form> : null}
              </div>
            </div>
          ))}
          {closedPayouts.length > 0 ? <h4 className="pt-2 text-sm font-semibold">Abgeschlossen</h4> : null}
          {closedPayouts.slice(0, 10).map((request) => <Row key={request.id} title={`${canManage ? `${request.child.name} · ` : ""}${payoutMethodLabel(request.method)}`} detail={[payoutLabels[request.status], formatInstant(request.paidAt ?? request.reviewedAt ?? request.updatedAt), request.reviewReason].filter(Boolean).join(" · ")} end={formatCents(request.amountCents)} />)}
        </Panel>

        <Panel title="Verlauf">
          {accounts.every((account) => account.entries.length === 0) ? <Hint>Hier erscheinen freigegebene Zeiten, Korrekturen und Auszahlungen.</Hint> : null}
          {accounts.filter((account) => account.entries.length > 0).map((account) => (
            <div key={account.child.id} className="grid gap-2">
              {canManage ? <h4 className="text-sm font-semibold">{account.child.name}</h4> : null}
              {account.entries.map((entry) => (
                <Row
                  key={entry.id}
                  title={entry.note ?? "Buchung"}
                  detail={`${formatInstant(entry.createdAt)} · danach ${formatCents(entry.balanceAfterCents)}`}
                  end={<strong className={entry.amountCents < 0 ? "text-rose-700" : "text-emerald-700"}>{formatCents(entry.amountCents)}</strong>}
                />
              ))}
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
