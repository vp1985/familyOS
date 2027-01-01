import {
  createFinanceAccountAction,
  createMoneyRuleAction,
  createMoneyTransactionAction,
  deactivateMoneyRuleAction,
  deleteFinanceAccountAction,
  updateFinanceAccountAction,
  updateMoneyRuleAction,
  markMoneyOccurrenceStatusAction,
  reverseMoneyOccurrenceAction,
  reverseMoneyTransactionAction,
  updateChildCashAccountSettingsAction,
} from "@/app/app/finance/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, MemberSelect, SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { centsToInput } from "@/lib/money";
import { getChildMoneyOverview, moneyOccurrenceStatusLabel, sumChildMoneyRules } from "@/lib/child-money";
import { canChildBookKind, childCashAccountNameSuggestions, financeAccountKindLabel, formatCents, getChildFinanceOverview, moneyTransactionLabel } from "@/lib/finances";
import { formatInstant } from "@/lib/local-time";

const statusOptions = [
  ["PAID_CASH", "Bar gegeben"],
  ["TRANSFERRED", "Überwiesen"],
  ["SAVED", "Gespart"],
  ["SKIPPED", "Ausgelassen"],
  ["OPEN", "Wieder öffnen"],
] as const;

type Accounts = Awaited<ReturnType<typeof getChildFinanceOverview>>["accounts"];

function AccountOptions({ accounts }: { accounts: Accounts }) {
  return accounts.map((account) => <option key={account.id} value={account.id}>{account.member.name}: {account.name}</option>);
}

function MoneyRuleFields({ accounts, rule }: { accounts: Accounts; rule?: Awaited<ReturnType<typeof getChildMoneyOverview>>["rules"][number] }) {
  return (
    <>
      <FormField label="Titel" name="title" placeholder="z. B. Taschengeld" defaultValue={rule?.title} required />
      <FormField label="Betrag in €" name="amount" inputMode="decimal" placeholder="10,00" defaultValue={centsToInput(rule?.amountCents)} required />
      <SelectField label="Zielkonto" name="financeAccountId" defaultValue={rule?.financeAccountId ?? ""}>
        <option value="">Nur abhaken, nicht buchen</option>
        <AccountOptions accounts={accounts} />
      </SelectField>
      <FormField label="Hinweis zum Ziel (optional)" name="destinationLabel" placeholder="z. B. bar, Sparkonto" defaultValue={rule && rule.destinationLabel !== rule.account?.name ? rule.destinationLabel ?? undefined : undefined} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="autoConfirm" defaultChecked={rule?.autoConfirm} className="size-4" /> Jeden Monat automatisch buchen</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="visibleToChild" defaultChecked={rule?.visibleToChild ?? true} className="size-4" /> Für das Kind sichtbar</label>
      <Button type="submit">Speichern</Button>
    </>
  );
}

export default async function FinancePage() {
  const { accounts, children, transactions, totalBalanceCents } = await getChildFinanceOverview();
  const { dueMonth, rules, occurrences, children: moneyChildren, ledgerBalances } = await getChildMoneyOverview();
  const activeRules = rules.filter((rule) => rule.active);
  const openCount = occurrences.filter((occurrence) => occurrence.status === "OPEN").length;

  if (children.length === 0) {
    return <EmptyState title="Noch keine Kinderkonten" description="Lege zuerst unter Familie ein Kinderprofil an. Das Konto entsteht automatisch." />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kinderkonten"
        actions={(
          <>
            <Drawer label="Geld buchen" title="Geldbewegung eintragen">
              <form action={createMoneyTransactionAction} className="grid gap-4">
                <SelectField label="Konto" name="financeAccountId" defaultValue="" required>
                  <option value="" disabled>Bitte wählen</option>
                  <AccountOptions accounts={accounts} />
                </SelectField>
                <SelectField label="Art" name="type" defaultValue="allowance" hint="„Korrektur“ setzt den Kontostand genau auf den Betrag.">
                  <option value="allowance">Einzahlung / Taschengeld</option>
                  <option value="loan">Auszahlung / Leihe</option>
                  <option value="repayment">Rückzahlung vom Kind</option>
                  <option value="adjustment">Korrektur auf Betrag</option>
                </SelectField>
                <FormField label="Betrag in €" name="amount" inputMode="decimal" placeholder="5,00" required />
                <FormField label="Titel (optional)" name="title" />
                <Button type="submit">Buchen</Button>
              </form>
            </Drawer>
            <Drawer label="Monatlicher Betrag" title="Monatlichen Betrag anlegen" variant="secondary">
              <form action={createMoneyRuleAction} className="grid gap-4">
                <MemberSelect members={moneyChildren} name="childId" label="Kind" />
                <SelectField label="Art" name="direction" defaultValue="INCOME">
                  <option value="INCOME">Einnahme</option>
                  <option value="EXPENSE">Abzug</option>
                </SelectField>
                <MoneyRuleFields accounts={accounts} />
              </form>
            </Drawer>
            <Drawer label="Konto anlegen" title="Konto anlegen" variant="secondary">
              <form action={createFinanceAccountAction} className="grid gap-4">
                <MemberSelect members={moneyChildren} label="Kind" />
                <FormField label="Kontoname" name="name" placeholder="z. B. Führerschein" list="account-name-suggestions" required />
                <datalist id="account-name-suggestions">{childCashAccountNameSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist>
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Kontoart" name="kind" defaultValue="CASH">
                    {["CASH", "GIRO", "SAVINGS", "DAY_MONEY", "HOME_SAVINGS", "OTHER"].map((kind) => <option key={kind} value={kind}>{financeAccountKindLabel(kind as Accounts[number]["kind"])}</option>)}
                  </SelectField>
                  <FormField label="Anfangsbestand in €" name="openingBalance" inputMode="decimal" placeholder="0,00" />
                </div>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="childCanBook" defaultChecked className="mt-0.5 size-4" /> Kind darf selbst buchen (nur bei Bargeld und Sparen zu Hause)</label>
                <Button type="submit">Konto anlegen</Button>
              </form>
            </Drawer>
            <Drawer label="Spardosen-Freigabe" title="Wer darf Spardosen anlegen?" variant="secondary">
              <div className="grid gap-4">
                {children.map((child) => (
                  <form key={child.id} action={updateChildCashAccountSettingsAction} className="grid gap-3 rounded-2xl bg-slate-50 p-3">
                    <input type="hidden" name="childId" value={child.id} />
                    <p className="font-semibold">{child.name}</p>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="childCanCreateCashAccounts" defaultChecked={child.childCanCreateCashAccounts} className="size-4" /> darf eigene Spardosen anlegen</label>
                    <FormField label="Höchstens" name="childCashAccountLimit" type="number" min="0" max="10" defaultValue={child.childCashAccountLimit} />
                    <Button type="submit" size="sm" className="justify-self-start">Speichern</Button>
                  </form>
                ))}
              </div>
            </Drawer>
          </>
        )}
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Alle Kinder zusammen" value={formatCents(totalBalanceCents)} />
        {children.slice(0, 3).map((child) => (
          <Stat key={child.id} label={<MemberName member={child} fallback="🧒" />} value={formatCents(accounts.filter((account) => account.familyMemberId === child.id).reduce((sum, account) => sum + account.balanceCents, 0))} />
        ))}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <div className="grid gap-4">
          <Panel title="Konten">
            {accounts.map((account) => (
              <Row
                key={account.id}
                title={<><MemberName member={account.member} fallback="🧒" />: {account.name}</>}
                detail={[financeAccountKindLabel(account.kind), account.childManaged ? "vom Kind angelegt" : null, account.childCanBook ? "Kind darf buchen" : null].filter(Boolean).join(" · ")}
                end={(
                  <>
                    <strong>{formatCents(account.balanceCents)}</strong>
                    <Drawer label="Bearbeiten" title={`Konto von ${account.member.name}`} size="sm" variant="ghost">
                      <form action={updateFinanceAccountAction.bind(null, account.id)} className="grid gap-4">
                        <FormField label="Kontoname" name="name" defaultValue={account.name} minLength={2} required />
                        {canChildBookKind(account.kind) ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="childCanBook" defaultChecked={account.childCanBook} className="size-4" /> Kind darf selbst buchen</label> : null}
                        <Button type="submit">Konto speichern</Button>
                      </form>
                      {account.isDefault || account.balanceCents !== 0 ? null : <form action={deleteFinanceAccountAction.bind(null, account.id)} className="mt-4"><ConfirmButton question={`Konto „${account.name}“ löschen?`}>Leeres Konto löschen</ConfirmButton></form>}
                    </Drawer>
                  </>
                )}
              />
            ))}
          </Panel>
          <Panel title="Haushaltsbuch der Kinder">
            {moneyChildren.map((child) => (
              <div key={child.id} className="grid gap-1.5">
                <div className="flex justify-between text-sm font-semibold"><span>{child.name}</span><span>{formatCents(ledgerBalances.get(child.id) ?? 0)}</span></div>
                {child.childLedgerEntries.length === 0 ? <Hint>Keine für Eltern sichtbaren Einträge.</Hint> : null}
                {child.childLedgerEntries.map((entry) => (
                  <Row key={entry.id} title={entry.title} detail={[entry.account?.name, entry.categoryLabel].filter(Boolean).join(" · ")} end={formatCents(entry.direction === "EXPENSE" ? -entry.amountCents : entry.amountCents)} />
                ))}
              </div>
            ))}
          </Panel>
        </div>

        <div className="grid gap-4">
          <Panel title={`Dieser Monat (${dueMonth})`} badge={openCount > 0 ? `${openCount} offen` : undefined}>
            {occurrences.length === 0 ? <Hint>Noch keine monatlichen Beträge angelegt.</Hint> : null}
            {occurrences.map((occurrence) => {
              const reversed = occurrence.status === "REVERSED" || Boolean(occurrence.bookedTransaction?.reversalTransaction);
              return (
                <div key={occurrence.id} className="grid gap-2 rounded-2xl bg-slate-50 p-3 text-sm lg:rounded-xl">
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="font-semibold">{occurrence.child.name}: {occurrence.titleSnapshot}</p>
                      <p className="text-xs text-slate-500">{occurrence.destinationSnapshot}</p>
                    </div>
                    <div className="text-right">
                      <strong>{formatCents(occurrence.rule.direction === "EXPENSE" ? -occurrence.amountCentsSnapshot : occurrence.amountCentsSnapshot)}</strong>
                      <p className="text-xs text-slate-500">{reversed ? "Storniert" : moneyOccurrenceStatusLabel(occurrence.status)}</p>
                    </div>
                  </div>
                  {reversed ? null : occurrence.bookedTransaction ? (
                    <form action={reverseMoneyOccurrenceAction}>
                      <input type="hidden" name="occurrenceId" value={occurrence.id} />
                      <ConfirmButton question="Buchung für diesen Monat stornieren?">Stornieren</ConfirmButton>
                    </form>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {statusOptions.filter(([status]) => status !== occurrence.status).map(([status, label]) => (
                        <form action={markMoneyOccurrenceStatusAction} key={status}>
                          <input type="hidden" name="occurrenceId" value={occurrence.id} />
                          <input type="hidden" name="status" value={status} />
                          <Button type="submit" size="sm" variant="secondary">{label}</Button>
                        </form>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </Panel>
          <Panel title="Monatliche Beträge">
            {activeRules.length === 0 ? <Hint>Lege z. B. Taschengeld als monatlichen Betrag an.</Hint> : null}
            {moneyChildren.map((child) => {
              const childRules = activeRules.filter((rule) => rule.childId === child.id);
              if (childRules.length === 0) return null;
              return (
                <div key={child.id} className="grid gap-1.5">
                  <div className="flex justify-between text-sm font-semibold"><span>{child.name}</span><span>{formatCents(sumChildMoneyRules(childRules))}</span></div>
                  {childRules.map((rule) => (
                    <Row
                      key={rule.id}
                      title={rule.title}
                      detail={[rule.account?.name || rule.destinationLabel, rule.autoConfirm ? "automatisch" : "von Hand", rule.visibleToChild ? null : "für Kind verborgen"].filter(Boolean).join(" · ")}
                      end={(
                        <>
                          {formatCents(rule.direction === "EXPENSE" ? -rule.amountCents : rule.amountCents)}
                          <Drawer label="Bearbeiten" title={`${rule.title} (${child.name})`} size="sm" variant="ghost">
                            <form action={updateMoneyRuleAction.bind(null, rule.id)} className="grid gap-4">
                              <input type="hidden" name="childId" value={child.id} />
                              <input type="hidden" name="direction" value={rule.direction} />
                              <Hint>Gilt ab diesem Monat, wenn er noch offen ist, sonst ab dem nächsten.</Hint>
                              <MoneyRuleFields accounts={accounts.filter((account) => account.familyMemberId === child.id)} rule={rule} />
                            </form>
                          </Drawer>
                          <form action={deactivateMoneyRuleAction}>
                            <input type="hidden" name="ruleId" value={rule.id} />
                            <ConfirmButton question={`„${rule.title}“ beenden?`}>Beenden</ConfirmButton>
                          </form>
                        </>
                      )}
                    />
                  ))}
                </div>
              );
            })}
          </Panel>
        </div>

        <Panel title="Verlauf">
          {transactions.length === 0 ? <Hint>Noch keine Buchungen.</Hint> : null}
          {transactions.map((transaction) => (
            <Row
              key={transaction.id}
              title={transaction.title}
              detail={<>{transaction.member.name}{transaction.account ? ` · ${transaction.account.name}` : ""} · {moneyTransactionLabel(transaction.type)} · {formatInstant(transaction.createdAt)} · danach {formatCents(transaction.balanceAfterCents)}</>}
              end={(
                <>
                  <strong className={transaction.amountCents < 0 ? "text-rose-700" : "text-emerald-700"}>{formatCents(transaction.amountCents)}</strong>
                  {transaction.reversalTransaction ? <Badge>storniert</Badge> : transaction.type !== "reversal" && transaction.bookedOccurrences.length === 0 ? (
                    <form action={reverseMoneyTransactionAction}>
                      <input type="hidden" name="transactionId" value={transaction.id} />
                      <ConfirmButton question={`„${transaction.title}“ stornieren?`}>Storno</ConfirmButton>
                    </form>
                  ) : null}
                </>
              )}
            />
          ))}
        </Panel>
      </div>
    </div>
  );
}
