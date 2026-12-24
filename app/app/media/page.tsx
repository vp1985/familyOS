import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Drawer } from "@/components/ui/drawer";
import { FormField, MemberSelect, SelectField } from "@/components/ui/form-field";
import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { formatInstant, toLocalDateTimeInput } from "@/lib/local-time";
import {
  EDUCATION_CATEGORY_OPTIONS,
  MEDIA_RESTRICTION_TYPE_OPTIONS,
  MEDIA_TYPE_OPTIONS,
  educationCategoryLabel,
  getMediaPageData,
  isMediaRestrictionExpired,
  mediaRestrictionStatusLabel,
  mediaRestrictionTypeLabel,
  mediaTypeLabel,
} from "@/lib/media-time";
import {
  cancelMediaRestrictionAction,
  createMediaAllowanceRuleAction,
  createMediaRestrictionAction,
  deactivateMediaAllowanceRuleAction,
  updateMediaAllowanceRuleAction,
  releaseMediaRestrictionAction,
} from "./actions";

type Options = ReadonlyArray<{ value: string; label: string }>;

function OptionList({ options }: { options: Options }) {
  return options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>);
}

function ruleLabel(rule: { minutesPerDay: number | null; minutesPerWeek: number | null }) {
  return [
    rule.minutesPerDay !== null ? `${rule.minutesPerDay} Min./Tag` : null,
    rule.minutesPerWeek !== null ? `${rule.minutesPerWeek} Min./Woche` : null,
  ].filter(Boolean).join(" · ") || "ohne Minutenlimit";
}

type MediaData = Awaited<ReturnType<typeof getMediaPageData>>;

function AllowanceFields({ members, rule }: { members: MediaData["children"]; rule?: MediaData["rules"][number] }) {
  return (
    <>
      <MemberSelect members={members} name="childId" label="Für wen?" emptyLabel="Alle Kinder (nach Alter)" defaultValue={rule?.childId ?? ""} />
      <SelectField label="Medienart" name="mediaType" defaultValue={rule?.mediaType ?? "PHONE"}><OptionList options={MEDIA_TYPE_OPTIONS} /></SelectField>
      <div className="grid grid-cols-3 gap-3">
        <FormField label="Ab Alter" name="minAgeYears" type="number" min="0" max="25" placeholder="8" defaultValue={rule?.minAgeYears ?? undefined} />
        <FormField label="Min./Tag" name="minutesPerDay" type="number" min="0" placeholder="30" defaultValue={rule?.minutesPerDay ?? undefined} />
        <FormField label="Min./Woche" name="minutesPerWeek" type="number" min="0" placeholder="180" defaultValue={rule?.minutesPerWeek ?? undefined} />
      </div>
      <p className="text-xs text-slate-500">Altersregeln brauchen einen Geburtstag im Profil.</p>
      <FormField label="Notiz (optional)" name="note" placeholder="z. B. nur nach Hausaufgaben" defaultValue={rule?.note ?? undefined} />
      <Button type="submit">Grundzeit speichern</Button>
    </>
  );
}

export default async function MediaPage() {
  const { children, rules, restrictions, ruleEvents } = await getMediaPageData();
  const now = new Date();
  const active = restrictions.filter((restriction) => restriction.status === "ACTIVE");
  const closed = restrictions.filter((restriction) => restriction.status !== "ACTIVE").reverse().slice(0, 12);
  const activeRules = rules.filter((rule) => rule.active);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medienzeit"
        description="Grundzeiten je Kind oder Alter, dazu zeitlich begrenzte Pausen."
        actions={(
          <>
            <Drawer label="Grundzeit anlegen" title="Grundzeit anlegen">
              <form action={createMediaAllowanceRuleAction} className="grid gap-4"><AllowanceFields members={children} /></form>
            </Drawer>
            <Drawer label="Einschränkung" title="Medien pausieren oder reduzieren" variant="secondary" disabled={children.length === 0}>
              <form action={createMediaRestrictionAction} className="grid gap-4">
                <MemberSelect members={children} name="childId" label="Kind" />
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Medienart" name="mediaType" defaultValue="APP"><OptionList options={MEDIA_TYPE_OPTIONS} /></SelectField>
                  <SelectField label="Art" name="restrictionType" defaultValue="BLOCKED"><OptionList options={MEDIA_RESTRICTION_TYPE_OPTIONS} /></SelectField>
                  <FormField label="App/Gerät" name="appOrDeviceLabel" placeholder="YouTube, Switch" />
                  <FormField label="Reduziert auf Min." name="reducedMinutes" type="number" min="0" placeholder="15" />
                  <FormField label="Start" name="startsAt" type="datetime-local" defaultValue={toLocalDateTimeInput(now)} required />
                  <FormField label="Ende" name="endsAt" type="datetime-local" required />
                </div>
                <fieldset className="grid grid-cols-2 gap-3 rounded-2xl bg-emerald-50 p-3">
                  <legend className="sr-only">Umwandlung in Fokuszeit</legend>
                  <p className="col-span-2 text-xs text-emerald-900">Nur bei „Umwandlung in Fokuszeit“: Es entsteht automatisch eine Aufgabe für das Kind.</p>
                  <FormField label="Fokus-Minuten" name="convertedToEducationMinutes" type="number" min="0" placeholder="wie reduziert" />
                  <SelectField label="Womit?" name="educationCategoryKey" defaultValue="learning"><OptionList options={EDUCATION_CATEGORY_OPTIONS} /></SelectField>
                  <div className="col-span-2"><FormField label="Das Kind sieht" name="childVisibleReasonLabel" placeholder="Fokuszeit" /></div>
                </fieldset>
                <FormField label="Erinnern ab (optional)" name="remindAt" type="datetime-local" />
                <SelectField label="Regelverstoß (optional)" name="ruleEventId" defaultValue="">
                  <option value="">Ohne Bezug</option>
                  {ruleEvents.map((event) => <option key={event.id} value={event.id}>{event.member.name}: {event.rule.title}</option>)}
                </SelectField>
                <FormField label="Notiz für Eltern (optional)" name="reasonNote" />
                <Button type="submit">Einschränkung speichern</Button>
              </form>
            </Drawer>
          </>
        )}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-4">
          <Panel title="Einschränkungen" badge={active.length} bodyClassName="xl:grid-cols-2">
            {active.length === 0 ? <Hint>Gerade ist nichts eingeschränkt.</Hint> : null}
            {active.map((restriction) => {
              const expired = isMediaRestrictionExpired(restriction, now);
              const planned = restriction.startsAt > now;
              return (
                <article key={restriction.id} className={`grid content-start gap-2 rounded-2xl p-3 text-sm lg:rounded-xl ${expired ? "bg-amber-50" : "bg-slate-50"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold">{restriction.child.name}: {restriction.appOrDeviceLabel || mediaTypeLabel(restriction.mediaType)}</h4>
                    <Badge tone={expired ? "amber" : "slate"}>{expired ? "Zeit ist um" : planned ? "geplant" : "aktiv"}</Badge>
                  </div>
                  <p className="text-slate-600">
                    {mediaRestrictionTypeLabel(restriction.restrictionType)}{restriction.restrictionType === "REDUCED" && restriction.reducedMinutes !== null ? ` auf ${restriction.reducedMinutes} Min.` : ""} · {formatInstant(restriction.startsAt)} bis {formatInstant(restriction.endsAt)}
                  </p>
                  {restriction.restrictionType === "CONVERTED_TO_EDUCATION" ? <p>{restriction.convertedToEducationMinutes ?? 0} Minuten {educationCategoryLabel(restriction.educationCategoryKey)}{restriction.linkedTaskOccurrence ? ` · Aufgabe: ${restriction.linkedTaskOccurrence.titleSnapshot}` : ""}</p> : null}
                  {restriction.reasonNote ? <p>{restriction.reasonNote}</p> : null}
                  {restriction.ruleEvent ? <p className="text-amber-900">Bezug: {restriction.ruleEvent.rule.title}</p> : null}
                  <div className="flex gap-2">
                    <form action={releaseMediaRestrictionAction.bind(null, restriction.id)}><Button type="submit" size="sm">Freischalten</Button></form>
                    <form action={cancelMediaRestrictionAction.bind(null, restriction.id)}><Button type="submit" size="sm" variant="secondary">Aufheben</Button></form>
                  </div>
                </article>
              );
            })}
          </Panel>
          {closed.length > 0 ? (
            <Panel title="Früher" bodyClassName="xl:grid-cols-2">
              {closed.map((restriction) => <Row key={restriction.id} title={`${restriction.child.name}: ${restriction.appOrDeviceLabel || mediaTypeLabel(restriction.mediaType)}`} detail={`bis ${formatInstant(restriction.endsAt)}`} end={<Badge>{mediaRestrictionStatusLabel(restriction.status)}</Badge>} />)}
            </Panel>
          ) : null}
        </div>

        <Panel title="Grundzeiten" badge={activeRules.length}>
          {activeRules.length === 0 ? <Hint>Noch keine Grundzeit angelegt.</Hint> : null}
          {activeRules.map((rule) => (
            <Row
              key={rule.id}
              title={`${mediaTypeLabel(rule.mediaType)}: ${ruleLabel(rule)}`}
              detail={[rule.child ? `nur ${rule.child.name}` : rule.minAgeYears !== null ? `ab ${rule.minAgeYears} Jahren` : "für alle Kinder", rule.note].filter(Boolean).join(" · ")}
              end={(
                <>
                  <Drawer label="Bearbeiten" title="Grundzeit bearbeiten" size="sm" variant="ghost">
                    <form action={updateMediaAllowanceRuleAction.bind(null, rule.id)} className="grid gap-4"><AllowanceFields members={children} rule={rule} /></form>
                  </Drawer>
                  <form action={deactivateMediaAllowanceRuleAction.bind(null, rule.id)}><ConfirmButton question="Diese Grundzeit beenden?">Beenden</ConfirmButton></form>
                </>
              )}
            />
          ))}
        </Panel>
      </div>
    </div>
  );
}
