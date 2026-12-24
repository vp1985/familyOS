"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { deleteShoppingItemAction, setShoppingItemCheckedAction, updateShoppingItemAction } from "@/app/app/shopping/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint, Panel } from "@/components/ui/page";
import { groupShoppingItems, shoppingSections, type ShoppingSectionKey } from "@/lib/shopping-format";
import { cn } from "@/lib/utils";

const REFRESH_MS = 5000;

export type ShoppingListItem = {
  id: string;
  name: string;
  quantity: string | null;
  section: ShoppingSectionKey;
  checked: boolean;
  checkedBy: string | null;
  origin: string;
  canEdit: boolean;
};

export function ShoppingList({ items }: { items: ShoppingListItem[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [shown, applyCheck] = useOptimistic(items, (current, change: { id: string; checked: boolean }) =>
    current.map((item) => (item.id === change.id ? { ...item, checked: change.checked, checkedBy: null } : item)));

  // Änderungen der anderen nachladen, solange die Seite sichtbar und kein Formular offen ist.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  const toggle = (item: ShoppingListItem) => startTransition(async () => {
    applyCheck({ id: item.id, checked: !item.checked });
    try {
      await setShoppingItemCheckedAction(item.id, !item.checked);
      setFailed(false);
    } catch (error) {
      unstable_rethrow(error);
      setFailed(true);
    }
  });

  const open = shown.filter((item) => !item.checked);
  const done = shown.filter((item) => item.checked);

  return (
    <div className="space-y-4">
      {failed ? <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">Das wurde nicht gespeichert. Prüfe die Verbindung und tippe noch einmal.</p> : null}
      {open.length === 0 ? <Hint>{done.length > 0 ? "Alles im Wagen." : "Die Liste ist leer."}</Hint> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {groupShoppingItems(open).map((group) => (
          <Panel key={group.key} title={<><span aria-hidden="true">{group.icon}</span>{group.label}</>} badge={group.items.length}>
            {group.items.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} />)}
          </Panel>
        ))}
      </div>
      {done.length > 0 ? (
        <Panel title="Im Wagen" badge={done.length} bodyClassName="lg:grid-cols-2 xl:grid-cols-3">
          {done.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} />)}
        </Panel>
      ) : null}
    </div>
  );
}

function ItemRow({ item, onToggle }: { item: ShoppingListItem; onToggle: (item: ShoppingListItem) => void }) {
  return (
    <div className="flex min-w-0 items-center rounded-2xl bg-slate-50 lg:rounded-xl">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2">
        <input type="checkbox" checked={item.checked} onChange={() => onToggle(item)} className="size-6 shrink-0 accent-emerald-600" />
        <span className="min-w-0">
          <span className={cn("block font-semibold break-words text-slate-950", item.checked && "text-slate-400 line-through")}>
            {item.quantity ? `${item.quantity} ` : ""}{item.name}
          </span>
          <span className="block text-xs break-words text-slate-500">{item.checked && item.checkedBy ? `abgehakt von ${item.checkedBy}` : item.origin}</span>
        </span>
      </label>
      {item.canEdit ? (
        <Drawer label="✎" ariaLabel={`${item.name} bearbeiten`} title="Eintrag bearbeiten" variant="ghost" className="min-w-11 px-2">
          <form action={updateShoppingItemAction.bind(null, item.id)} className="grid gap-4">
            <FormField label="Was" name="name" defaultValue={item.name} maxLength={80} required />
            <FormField label="Menge (optional)" name="quantity" defaultValue={item.quantity ?? ""} maxLength={40} />
            <SelectField label="Bereich" name="section" defaultValue={item.section}>
              {shoppingSections.map((section) => <option key={section.key} value={section.key}>{section.label}</option>)}
            </SelectField>
            <Button type="submit">Speichern</Button>
          </form>
          <form action={deleteShoppingItemAction.bind(null, item.id)} className="mt-3">
            <ConfirmButton question={`„${item.name}“ löschen?`} variant="danger" size="md" className="w-full">Löschen</ConfirmButton>
          </form>
        </Drawer>
      ) : null}
    </div>
  );
}
