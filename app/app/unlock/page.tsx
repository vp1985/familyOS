import { RefreshWhilePending } from "@/components/unlock/refresh-while-pending";
import { CategorySettings, DeviceLimitForm, RulesForm } from "@/components/unlock/settings-forms";
import { UnlockStats } from "@/components/unlock/unlock-stats";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { formatInstant } from "@/lib/local-time";
import { getUnlockPageData, type UnlockCategoryView, type UnlockChild } from "@/lib/screen-time";
import type { Catalog } from "@/lib/unlock-gateway";
import { reportOwnTaskAction, startUnlockAction } from "./actions";

const time = (date: Date) => formatInstant(date, { timeStyle: "short" });

const statusBadges = {
  pending: <Badge>wird geschaltet …</Badge>,
  confirmed: null,
  failed: <Badge tone="red">hat nicht geklappt</Badge>,
  unknown: <Badge tone="amber">nicht bestätigt</Badge>,
};

function TodayList({ unlocks }: { unlocks: UnlockChild["unlocks"] }) {
  return unlocks.map((unlock) => (
    <Row
      key={unlock.id}
      title={`${unlock.title}${unlock.minutes ? `, ${unlock.minutes} Min.` : ""}`}
      detail={[unlock.devices, unlock.status === "failed" ? time(unlock.startsAt) : `${time(unlock.startsAt)} bis etwa ${time(unlock.endsAt)} Uhr`, unlock.byParent ? "von den Eltern" : null].filter(Boolean).join(" · ")}
      end={statusBadges[unlock.status]}
    />
  ));
}

function ChildView({ child, reachable }: { child: UnlockChild; reachable: boolean }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {child.tasks.length > 0 ? (
        <Panel title="Erst deine Aufgaben" badge={child.tasks.length} bodyClassName="gap-3">
          <p className="text-sm text-slate-600">Hast du das erledigt? Deine Eltern sehen deine Antwort.</p>
          {child.tasks.map((task) => (
            <article key={task.id} className="rounded-2xl bg-amber-50 p-4">
              <h4 className="text-lg font-bold text-slate-950">{task.title}</h4>
              {task.overdue ? <p className="text-xs text-slate-600">offen {task.overdue}</p> : null}
              {task.steps.length > 0 ? <ul className="mt-2 list-disc pl-5 text-sm text-slate-700">{task.steps.map((step, index) => <li key={index}>{step}</li>)}</ul> : null}
              {task.waiting ? <p className="mt-2 text-sm font-semibold text-amber-900">Gemeldet. Deine Eltern müssen das noch bestätigen.</p> : (
                <form action={reportOwnTaskAction.bind(null, task.id)} className="mt-3"><Button type="submit" className="min-h-12 w-full text-base">Ja, erledigt</Button></form>
              )}
            </article>
          ))}
        </Panel>
      ) : (
        <Panel title="Was möchtest du freischalten?" bodyClassName="gap-3">
          {child.rules.length === 0 ? <Hint>Deine Eltern haben noch nichts freigegeben.</Hint> : null}
          {child.rules.length > 0 && !reachable ? <Hint>Freischalten geht gerade nicht. Versuche es später noch einmal oder frag deine Eltern.</Hint> : null}
          {child.rules.length > 0 && reachable && !child.open ? <Hint>Freischalten geht von {child.unlockFrom} bis {child.unlockUntil} Uhr.</Hint> : null}
          {reachable && child.open ? child.rules.map((rule) => (
            <article key={rule.id} className="grid gap-3 rounded-2xl bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-lg font-bold text-slate-950">{rule.categoryName}</h4><Badge tone={rule.left > 0 ? "green" : "slate"}>noch {rule.left} von {rule.minutesPerDay} Min.</Badge></div>
              {rule.limitsApps && rule.baseMinutes > 0 ? <p className="text-sm text-slate-600">Ohne Freischalten: {rule.baseMinutes} Min. je App am Tag.</p> : null}
              {rule.devices.length === 0 ? <p className="text-sm text-slate-600">Das Gerät ist gerade nicht verfügbar.</p> : null}
              {rule.devices.map((device) => (
                <form key={device.id} action={startUnlockAction} className="grid gap-2">
                  <input type="hidden" name="target" value={`${rule.categoryId}|${device.id}`} />
                  <p className="text-sm text-slate-600">{device.name}{device.runningUntil ? `, frei bis etwa ${time(device.runningUntil)} Uhr` : ""}</p>
                  {device.durations.length === 0 ? <p className="text-sm text-slate-600">Heute geht hier nichts mehr.</p> : (
                    <div className="flex flex-wrap gap-2">{device.durations.map((minutes) => <Button key={minutes} type="submit" name="minutes" value={minutes} className="min-h-12 flex-1 text-base whitespace-nowrap">{device.runningUntil ? "+" : ""}{minutes} Min.</Button>)}</div>
                  )}
                </form>
              ))}
            </article>
          )) : null}
        </Panel>
      )}
      <Panel title="Heute">
        {child.unlocks.length === 0 ? <Hint>Heute noch nichts freigeschaltet.</Hint> : null}
        <TodayList unlocks={child.unlocks} />
        {child.stats.length > 0 ? <UnlockStats title="Freigeschaltet" stats={child.stats} /> : null}
        {child.usage.length > 0 ? <UnlockStats title="Apps genutzt" stats={child.usage} /> : null}
      </Panel>
    </div>
  );
}

function ParentUnlockForm({ child, categories, catalog }: { child: UnlockChild; categories: UnlockCategoryView[]; catalog: Catalog }) {
  return (
    <form action={startUnlockAction} className="grid gap-4">
      <input type="hidden" name="childId" value={child.id} />
      <SelectField label="Was und wo?" name="target">
        {categories.map((category) => (
          <optgroup key={category.id} label={category.name}>
            {category.devices.map((device) => <option key={device.id} value={`${category.id}|${device.id}`}>{category.name}: {device.owner}, {device.name}</option>)}
          </optgroup>
        ))}
      </SelectField>
      <SelectField label="Wie lange?" name="minutes" hint="Läuft schon etwas, wird es verlängert. Zählt nicht zum Limit des Kindes und fragt keine Aufgaben ab.">
        {catalog.durations.map((minutes) => <option key={minutes} value={minutes}>{minutes} Minuten</option>)}
      </SelectField>
      <Button type="submit">Freischalten</Button>
    </form>
  );
}

function ParentView({ children: kids, categories, catalog }: { children: UnlockChild[]; categories: UnlockCategoryView[]; catalog: Catalog | null }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {kids.length === 0 ? <Hint>Noch keine Kinderprofile angelegt.</Hint> : null}
      {kids.map((child) => (
        <Panel key={child.id} title={`${child.icon ?? "👤"} ${child.name}`} action={catalog ? (
          <div className="flex gap-2">
            <Drawer label="Regeln" title={`Regeln für ${child.name}`} size="sm" variant="secondary"><RulesForm child={child} categories={categories} catalog={catalog} /></Drawer>
            <Drawer label="Freischalten" title={`Für ${child.name} freischalten`} size="sm" disabled={!categories.some((category) => category.devices.length > 0)}><ParentUnlockForm child={child} categories={categories.filter((category) => category.devices.length > 0)} catalog={catalog} /></Drawer>
          </div>
        ) : null}>
          {child.rules.length === 0 ? <Hint>Darf sich noch nichts selbst freischalten.</Hint> : <p className="px-1 text-xs text-slate-500">Selbst freischalten von {child.unlockFrom} bis {child.unlockUntil} Uhr</p>}
          {child.rules.map((rule) => <Row key={rule.id} title={rule.categoryName} detail={[rule.devices.map((device) => device.name).join(", "), rule.locked && catalog?.locks ? "sonst gesperrt" : null, !rule.limitsApps ? null : rule.baseMinutes > 0 ? `Apps ohne Freischalten: ${rule.baseMinutes} Min.` : "Apps ohne Freischalten gesperrt"].filter(Boolean).join(" · ")} end={<span className="tabular-nums">{rule.used} von {rule.minutesPerDay} Min.</span>} />)}
          {child.tasks.length > 0 ? <Row className="bg-amber-50" title={`Gesperrt bis: ${child.tasks.map((task) => task.title).join(", ")}`} /> : null}
          {child.unlocks.length > 0 ? <h4 className="px-1 pt-2 text-sm font-semibold text-slate-700">Heute</h4> : null}
          <TodayList unlocks={child.unlocks} />
          {child.stats.length > 0 ? <UnlockStats title="Freigeschaltet" stats={child.stats} /> : null}
          {child.usage.length > 0 ? <UnlockStats title="Apps genutzt" stats={child.usage} /> : null}
        </Panel>
      ))}
    </div>
  );
}

export default async function UnlockPage() {
  const { isChild, catalog, children, categories, limits, appsPending, locksPending } = await getUnlockPageData();
  return (
    <div className="space-y-5">
      <PageHeader title="Freischalten" description={isChild ? undefined : "Was sich Kinder pro Tag selbst freischalten dürfen, je Kategorie."} actions={!isChild && catalog ? (
        <>
          <Drawer label="Kategorien" title="Kategorien" size="sm" variant="secondary"><CategorySettings categories={categories} catalog={catalog} /></Drawer>
          <Drawer label="Geräte" title="Obergrenze je Gerät" size="sm" variant="secondary"><DeviceLimitForm catalog={catalog} limits={limits} /></Drawer>
        </>
      ) : null} />
      {!isChild && catalog && categories.length === 0 ? <Hint>Lege zuerst unter „Kategorien“ fest, was sich freischalten lässt.</Hint> : null}
      {children.some((child) => child.unlocks.some((unlock) => unlock.status === "pending")) ? <RefreshWhilePending /> : null}
      {appsPending.length > 0 ? <Hint>App-Limits werden noch übernommen: {appsPending.join(", ")}. Das dauert bis zu drei Minuten. Steht es länger hier, erreicht Family Access Home Assistant nicht.</Hint> : null}
      {locksPending.length > 0 ? <Hint>Sperren werden noch übernommen: {locksPending.join("; ")}. Das dauert bis zu zwei Minuten. Steht es länger hier, ist ein DNS-Server nicht erreichbar oder das Gerät lässt sich dort nicht sperren.</Hint> : null}
      {!isChild && !catalog ? <Hint>Family Access ist gerade nicht erreichbar. Regeln und Freischalten gehen erst wieder, wenn die Verbindung steht.</Hint> : null}
      {isChild ? children.map((child) => <ChildView key={child.id} child={child} reachable={catalog !== null} />) : <ParentView catalog={catalog} categories={categories}>{children}</ParentView>}
    </div>
  );
}
