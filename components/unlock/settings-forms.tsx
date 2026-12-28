import { addSuggestedCategoriesAction, deleteUnlockCategoryAction, saveDeviceLimitsAction, saveUnlockCategoryAction, saveUnlockRulesAction } from "@/app/app/unlock/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Hint } from "@/components/ui/page";
import type { UnlockCategoryView, UnlockChild } from "@/lib/screen-time";
import type { Catalog } from "@/lib/unlock-gateway";
import { appChoices, suggestedCategories } from "@/lib/unlock-rules";

function Choices({ legend, name, options, selected }: { legend: string; name: string; options: { value: string; label: string }[]; selected: string[] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-800">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <input type="checkbox" name={name} value={option.value} defaultChecked={selected.includes(option.value)} className="size-4" /> {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** „Alle Geräte von …“ gilt auch für Geräte, die später dazukommen. */
function ownerChoices(category: UnlockCategoryView) {
  return [...new Map(category.devices.flatMap((device) => device.ownerId ? [[device.ownerId, device.owner] as const] : []))].map(([value, owner]) => ({ value, label: `Alle Geräte von ${owner}` }));
}

export function RulesForm({ child, categories, catalog }: { child: UnlockChild; categories: UnlockCategoryView[]; catalog: Catalog }) {
  const minutes = catalog.durations.map((value) => ({ value: String(value), label: `${value} Min.` }));
  const usable = categories.filter((category) => category.devices.length > 0);
  const account = child.unlockAccount ?? catalog.accounts.find((entry) => entry.name.toLowerCase() === child.name.toLowerCase())?.id ?? "";
  return (
    <form action={saveUnlockRulesAction} className="grid gap-4">
      <input type="hidden" name="childId" value={child.id} />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Erlaubt ab" name="unlockFrom" type="time" defaultValue={child.unlockFrom} required />
        <FormField label="Schluss um" name="unlockUntil" type="time" defaultValue={child.unlockUntil} required />
      </div>
      <p className="text-xs text-slate-500">Jede Freischaltung muss bis „Schluss um“ enden.</p>
      {catalog.accounts.length > 0 ? (
        <SelectField label="Family-Link-Konto" name="account" defaultValue={account} hint="Damit gelten die App-Limits auf den eigenen Geräten des Kindes.">
          <option value="">keins, keine App-Limits</option>
          {catalog.accounts.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </SelectField>
      ) : null}
      {usable.length === 0 ? <Hint>Lege zuerst Kategorien an.</Hint> : null}
      {usable.map((category) => {
        const rule = child.rules.find((entry) => entry.categoryId === category.id);
        return (
          <details key={category.id} open={Boolean(rule)} className="rounded-2xl bg-slate-50 p-3">
            <summary className="min-h-8 cursor-pointer font-semibold">{category.name}{rule ? "" : <span className="font-normal text-slate-500"> · nicht erlaubt</span>}</summary>
            <div className="mt-3 grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Minuten pro Tag" name={`minutes|${category.id}`} type="number" min="0" max="480" placeholder="nicht erlaubt" defaultValue={rule?.minutesPerDay} />
                <FormField label="Höchstens so oft" name={`times|${category.id}`} type="number" min="0" max="20" placeholder="egal" defaultValue={rule?.timesPerDay ?? undefined} />
              </div>
              {catalog.accounts.length > 0 && category.apps.length > 0 ? (
                <FormField label="Je App ohne Freischalten" name={`base|${category.id}`} type="number" min="0" max="480" placeholder="0" defaultValue={rule?.baseMinutes || undefined} hint="Minuten am Tag für jede App. Leer heißt: ohne Freischalten gesperrt. Zu Hause sperrt zusätzlich das DNS." />
              ) : rule ? <input type="hidden" name={`base|${category.id}`} value={rule.baseMinutes} /> : null}
              <Choices legend="Geräte" name={`device|${category.id}`} options={[...ownerChoices(category), ...category.devices.map((device) => ({ value: device.id, label: `${device.owner}, ${device.name}` }))]} selected={rule?.deviceIds ?? []} />
              {catalog.locks && !category.services.includes("phone") ? (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name={`locked|${category.id}`} defaultChecked={rule?.locked ?? true} className="mt-0.5 size-4 shrink-0" />
                  <span>Ohne Freischalten gesperrt<span className="block text-xs text-slate-500">Auf allen gewählten Geräten zu Hause, bei gemeinsamen Geräten also für alle. Unterwegs sperrt das DNS nicht.</span></span>
                </label>
              ) : rule?.locked ? <input type="hidden" name={`locked|${category.id}`} value="on" /> : null}
              <Choices legend="Auswahl beim ersten Mal am Tag" name={`duration|${category.id}`} options={minutes} selected={rule?.durations.map(String) ?? ["15", "30"]} />
              <Choices legend="Danach verlängern um (leer: nur einmal am Tag)" name={`extend|${category.id}`} options={minutes} selected={rule?.extendDurations.map(String) ?? []} />
            </div>
          </details>
        );
      })}
      <Button type="submit">Speichern</Button>
    </form>
  );
}

function CategoryForm({ category, catalog }: { category?: UnlockCategoryView; catalog: Catalog }) {
  return (
    <form action={saveUnlockCategoryAction} className="grid gap-3">
      {category ? <input type="hidden" name="categoryId" value={category.id} /> : null}
      <FormField label="Name" name="name" maxLength={40} defaultValue={category?.name} required />
      <Choices legend="Gehört dazu" name="service" options={catalog.services.map((service) => ({ value: service.id, label: service.name }))} selected={category?.services ?? []} />
      {catalog.accounts.length > 0 && !category?.services.includes("phone") ? (
        <details open={Boolean(category?.apps.length)}>
          <summary className="min-h-8 cursor-pointer text-sm font-medium text-slate-800">Apps am Handy{category?.apps.length ? `: ${category.apps.length}` : ""}</summary>
          <p className="mb-2 text-xs text-slate-500">Sie sind ohne Freischalten gesperrt, bei jedem Kind mit einer Regel für diese Kategorie und einem eigenen Gerät darin.</p>
          <div className="max-h-72 overflow-y-auto"><Choices legend="Apps" name="app" options={appChoices(catalog, category?.apps)} selected={category?.apps ?? []} /></div>
        </details>
      ) : null}
      <Button type="submit" size="sm" variant="secondary">{category ? "Ändern" : "Anlegen"}</Button>
    </form>
  );
}

export function CategorySettings({ categories, catalog }: { categories: UnlockCategoryView[]; catalog: Catalog }) {
  return (
    <div className="grid gap-4">
      {suggestedCategories(catalog, categories).length > 0 ? (
        <form action={addSuggestedCategoriesAction} className="grid gap-2 rounded-2xl bg-emerald-50 p-3">
          <p className="text-sm text-slate-700">{categories.length === 0 ? "Mit Vorschlägen anfangen, z. B. Handyzeit oder Social Media." : "Einige Dienste gehören noch zu keiner Kategorie."} Ändern geht danach jederzeit.</p>
          <Button type="submit">Vorschläge anlegen</Button>
        </form>
      ) : null}
      {categories.map((category) => (
        <details key={category.id} className="rounded-2xl bg-slate-50 p-3">
          <summary className="min-h-8 cursor-pointer font-semibold">{category.name}{category.devices.length === 0 ? <span className="font-normal text-amber-800"> · kein passendes Gerät</span> : null}</summary>
          <div className="mt-3 grid gap-3">
            <CategoryForm category={category} catalog={catalog} />
            <form action={deleteUnlockCategoryAction.bind(null, category.id)}><ConfirmButton question={`„${category.name}“ mit allen Regeln der Kinder löschen? Die Statistik bleibt.`}>Löschen</ConfirmButton></form>
          </div>
        </details>
      ))}
      <details className="rounded-2xl bg-slate-50 p-3">
        <summary className="min-h-8 cursor-pointer font-semibold">Neue Kategorie</summary>
        <div className="mt-3"><CategoryForm catalog={catalog} /></div>
      </details>
    </div>
  );
}

export function DeviceLimitForm({ catalog, limits }: { catalog: Catalog; limits: Record<string, number> }) {
  return (
    <form action={saveDeviceLimitsAction} className="grid gap-4">
      <p className="text-sm text-slate-600">Minuten pro Tag, die alle Kinder zusammen auf einem Gerät freischalten können. Family Access erlaubt je Dienst höchstens {catalog.dailyMinutes} Minuten, auch für Eltern.</p>
      {catalog.devices.map((device) => (
        <FormField key={device.id} label={`${device.owner}, ${device.name}${device.services.includes("phone") ? " (Handyzeit)" : ""}`} name={`limit|${device.id}`} type="number" min="0" max="1440" placeholder="keine eigene Obergrenze" defaultValue={limits[device.id]} />
      ))}
      <Button type="submit">Speichern</Button>
    </form>
  );
}
