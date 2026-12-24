import { addShoppingItemsAction, finishShoppingAction } from "@/app/app/shopping/actions";
import { ShoppingList } from "@/components/shopping/shopping-list";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField } from "@/components/ui/form-field";
import { PageHeader } from "@/components/ui/page";
import { todayKey } from "@/lib/local-time";
import { getShoppingPageData } from "@/lib/shopping";
import { shoppingSections } from "@/lib/shopping-format";

export default async function ShoppingPage() {
  const { context, items } = await getShoppingPageData();
  const checkedCount = items.filter((item) => item.checked).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Einkaufsliste"
        actions={context.canManage && checkedCount > 0 ? (
          <Drawer label="Einkauf abschließen" title="Einkauf abschließen">
            <form action={finishShoppingAction} className="grid gap-4">
              <p className="text-sm text-slate-600">Alles, was abgehakt ist, verschwindet von der Liste. Mit Betrag wird der Einkauf als Ausgabe im Haushaltsbudget gebucht.</p>
              <FormField label="Betrag in Euro (optional)" name="amount" inputMode="decimal" placeholder="z. B. 64,20" />
              <FormField label="Titel" name="title" defaultValue="Einkauf" minLength={2} maxLength={80} required />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Kategorie" name="category" defaultValue="Lebensmittel" minLength={2} maxLength={40} required />
                <FormField label="Datum" name="occurredAt" type="date" defaultValue={todayKey()} required />
              </div>
              <Button type="submit">Abschließen</Button>
            </form>
          </Drawer>
        ) : null}
      />
      <form action={addShoppingItemsAction} className="grid items-end gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_12rem_auto] lg:rounded-2xl">
        <FormField label="Was fehlt?" name="text" placeholder="z. B. 2 l Milch, Eier, Brot" autoComplete="off" maxLength={1000} required />
        <SelectField label="Bereich" name="section" defaultValue="">
          <option value="">Automatisch</option>
          {shoppingSections.map((section) => <option key={section.key} value={section.key}>{section.label}</option>)}
        </SelectField>
        <Button type="submit">Hinzufügen</Button>
      </form>
      <ShoppingList items={items} />
    </div>
  );
}
