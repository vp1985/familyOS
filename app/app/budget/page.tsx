import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint, PageHeader, Panel, Row, Stat } from "@/components/ui/page";
import { formatCents } from "@/lib/finances";
import { getHouseholdBudgetData, householdBudgetCategorySuggestions, householdBudgetKindLabel, summarizeBudgetCategories } from "@/lib/household-budget";
import { formatInstant, todayKey } from "@/lib/local-time";
import { createHouseholdBudgetEntryAction, createHouseholdBudgetPlanItemAction, deactivateHouseholdBudgetPlanItemAction, deleteHouseholdBudgetEntryAction } from "./actions";

function shiftMonth(month: string, offset: number) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + offset, 1)).toISOString().slice(0, 7);
}

function monthLabel(month: string) {
  return new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00.000Z`));
}

function DirectionSelect() {
  return (
    <SelectField label="Art" name="direction" defaultValue="EXPENSE">
      <option value="EXPENSE">Ausgabe</option>
      <option value="INCOME">Einnahme</option>
    </SelectField>
  );
}

function Amount({ direction, cents }: { direction: string; cents: number }) {
  const income = direction === "INCOME";
  return <strong className={income ? "text-emerald-700" : "text-rose-700"}>{income ? "+" : "−"}{formatCents(cents)}</strong>;
}

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month, planItems, entries, summary } = await getHouseholdBudgetData((await searchParams).month);
  const categories = summarizeBudgetCategories(planItems, entries);
  const defaultDate = todayKey().startsWith(month) ? todayKey() : `${month}-01`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Haushalt"
        description="Plan und tatsächliche Ausgaben der Eltern. Für Kinder und Betreuer nicht sichtbar."
        actions={(
          <nav aria-label="Monat wählen" className="flex items-center gap-2">
            <Button asChild size="sm" variant="secondary"><Link href={`/app/budget?month=${shiftMonth(month, -1)}`} aria-label="Vorheriger Monat">←</Link></Button>
            <span className="min-w-32 text-center text-sm font-semibold">{monthLabel(month)}</span>
            <Button asChild size="sm" variant="secondary"><Link href={`/app/budget?month=${shiftMonth(month, 1)}`} aria-label="Nächster Monat">→</Link></Button>
          </nav>
        )}
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Übrig laut Plan" value={formatCents(summary.plannedBalanceCents)} tone={summary.plannedBalanceCents < 0 ? "red" : "green"} />
        <Stat label="Übrig tatsächlich" value={formatCents(summary.actualBalanceCents)} tone={summary.actualBalanceCents < 0 ? "red" : "green"} />
        <Stat label="Einnahmen geplant" value={formatCents(summary.plannedIncomeCents)} />
        <Stat label="Einnahmen tatsächlich" value={formatCents(summary.actualIncomeCents)} />
        <Stat label="Ausgaben geplant" value={formatCents(summary.plannedExpenseCents)} />
        <Stat label="Ausgaben tatsächlich" value={formatCents(summary.actualExpenseCents)} />
      </section>

      <datalist id="budget-categories">{householdBudgetCategorySuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          <Panel title="Ausgaben nach Kategorie" className="xl:col-span-2">
            {categories.length === 0 ? <Hint>Sobald Posten oder Buchungen da sind, siehst du hier Plan und Ist je Kategorie.</Hint> : null}
            {categories.map((category) => {
              const share = category.plannedCents > 0 ? Math.min(100, Math.round((category.actualCents / category.plannedCents) * 100)) : 100;
              const over = category.actualCents > category.plannedCents;
              return (
                <div key={category.category} className="text-sm">
                  <div className="flex justify-between gap-3"><span className="font-medium">{category.category}</span><span className={over ? "font-semibold text-rose-700" : "text-slate-600"}>{formatCents(category.actualCents)} von {formatCents(category.plannedCents)}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${over ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${category.actualCents === 0 ? 0 : share}%` }} /></div>
                </div>
              );
            })}
          </Panel>
          <Panel title="Buchungen" badge={entries.length}>
            {entries.length === 0 ? <Hint>Für diesen Monat ist noch nichts eingetragen.</Hint> : null}
            {entries.map((entry) => (
              <Row
                key={entry.id}
                title={entry.title}
                detail={`${entry.category} · ${formatInstant(entry.occurredAt, { dateStyle: "short" })}`}
                end={(
                  <>
                    <Amount direction={entry.direction} cents={entry.amountCents} />
                    <form action={deleteHouseholdBudgetEntryAction.bind(null, entry.id)}><ConfirmButton question={`„${entry.title}“ löschen?`} aria-label={`${entry.title} löschen`}>×</ConfirmButton></form>
                  </>
                )}
              />
            ))}
          </Panel>
          <Panel title="Geplante Posten pro Monat" badge={planItems.length}>
            {planItems.length === 0 ? <Hint>Starte mit Gehalt, Miete, Lebensmitteln oder Sparen.</Hint> : null}
            {planItems.map((item) => (
              <Row
                key={item.id}
                title={item.title}
                detail={`${item.category} · ${householdBudgetKindLabel(item.kind)}`}
                end={(
                  <>
                    <Amount direction={item.direction} cents={item.amountCents} />
                    <form action={deactivateHouseholdBudgetPlanItemAction}>
                      <input type="hidden" name="itemId" value={item.id} />
                      <ConfirmButton question={`„${item.title}“ aus dem Plan nehmen?`} aria-label={`${item.title} entfernen`}>×</ConfirmButton>
                    </form>
                  </>
                )}
              />
            ))}
          </Panel>
        </div>

        <div className="grid gap-4">
          <Panel title="Eintragen">
            <form action={createHouseholdBudgetEntryAction} className="grid gap-3">
              <input type="hidden" name="month" value={month} />
              <FormField label="Titel" name="title" placeholder="z. B. Wocheneinkauf" required />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Betrag in €" name="amount" placeholder="73,45" inputMode="decimal" required />
                <FormField label="Datum" name="occurredAt" type="date" defaultValue={defaultDate} />
                <FormField label="Kategorie" name="category" placeholder="Lebensmittel" list="budget-categories" required />
                <DirectionSelect />
              </div>
              <SelectField label="Gehört zu Posten (optional)" name="planItemId" defaultValue="">
                <option value="">Freier Eintrag</option>
                {planItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </SelectField>
              <Button type="submit">Eintrag speichern</Button>
            </form>
          </Panel>
          <Panel title="Monatlichen Posten planen">
            <form action={createHouseholdBudgetPlanItemAction} className="grid gap-3">
              <FormField label="Titel" name="title" placeholder="z. B. Miete" required />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Betrag in €" name="amount" placeholder="850,00" inputMode="decimal" required />
                <FormField label="Kategorie" name="category" placeholder="Wohnen" list="budget-categories" required />
                <DirectionSelect />
                <SelectField label="Typ" name="kind" defaultValue="FIXED">
                  {(["FIXED", "VARIABLE", "SAVING", "DEBT", "OTHER"] as const).map((kind) => <option key={kind} value={kind}>{householdBudgetKindLabel(kind)}</option>)}
                </SelectField>
              </div>
              <Button type="submit">Posten speichern</Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
