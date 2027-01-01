import type { TaskTemplate } from "@prisma/client";
import { PayFields } from "@/components/tasks/pay-fields";
import { FormField, SelectField, TextareaField } from "@/components/ui/form-field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Panel } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import { parseHolidayState } from "@/lib/holidays";
import { schoolHolidays } from "@/lib/school-holidays";
import { todayKey } from "@/lib/local-time";
import { centsToInput } from "@/lib/money";

type TaskDefaults = Partial<Omit<TaskTemplate, "startsAt" | "endsAt">> & {
  startDate?: string;
  endDate?: string;
  memberIds?: string[];
  subtasks?: string[];
};

/** Dieselben Felder beim Anlegen und Bearbeiten. Ohne `showUnlock` und `showTraining` bleiben die Angaben dazu unsichtbar erhalten. */
export function TaskFormFields({ members, showUnlock, showTraining, holidayState, defaults = {} }: { holidayState: string | null; showUnlock: boolean; showTraining: boolean; members: Array<{ id: string; name: string; icon: string | null }>; defaults?: TaskDefaults }) {
  const steps = defaults.subtasks ?? [];
  const state = parseHolidayState(holidayState);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <Panel title="Was und wer" bodyClassName="gap-4">
        <FormField label="Titel" name="title" placeholder="z. B. Zimmer aufräumen" defaultValue={defaults.title} minLength={2} required />
        <TextareaField label="Beschreibung (optional)" name="description" placeholder="Was genau soll erledigt werden?" defaultValue={defaults.description ?? undefined} />
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Kategorie" name="category" defaultValue={defaults.category ?? "Haushalt"} minLength={2} required />
          <SelectField label="Priorität" name="priority" defaultValue={defaults.priority ?? "medium"}>
            <option value="low">Niedrig</option>
            <option value="medium">Normal</option>
            <option value="high">Hoch</option>
          </SelectField>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-800">Personen (jede bekommt eine eigene Aufgabe)</legend>
          <div className="grid grid-cols-2 gap-2">
            {members.map((member) => (
              <label key={member.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <input type="checkbox" name="familyMemberId" value={member.id} defaultChecked={defaults.memberIds?.includes(member.id)} className="size-4" />
                <MemberName member={member} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium text-slate-800">Unteraufgaben (optional)</legend>
          {Array.from({ length: Math.max(5, steps.length + 1) }, (_, index) => <FormField key={index} label={`Schritt ${index + 1}`} name="subtask" defaultValue={steps[index]} />)}
        </fieldset>
      </Panel>

      <Panel title="Wann" bodyClassName="gap-4">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Startdatum" name="startsAt" type="date" defaultValue={defaults.startDate ?? todayKey()} required />
          <FormField label="Uhrzeit (optional)" name="dueTime" type="time" defaultValue={defaults.dueTime ?? undefined} />
        </div>
        <SelectField label="Wiederholung" name="recurrenceType" defaultValue={defaults.recurrenceType ?? "once"}>
          <option value="once">Einmalig</option>
          <option value="daily">Täglich</option>
          <option value="weekly">Wöchentlich</option>
          <option value="monthly">Monatlich</option>
          <option value="weekdays">Bestimmte Wochentage</option>
        </SelectField>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-800">Wochentage (nur für „Bestimmte Wochentage“)</legend>
          <div className="grid grid-cols-4 gap-2 text-sm">
            {([["Mo", 1], ["Di", 2], ["Mi", 3], ["Do", 4], ["Fr", 5], ["Sa", 6], ["So", 0]] as const).map(([label, value]) => (
              <label key={label} className="flex items-center gap-1.5 rounded-xl bg-slate-50 px-2 py-2">
                <input type="checkbox" name="weekday" value={value} defaultChecked={defaults.weekdays?.includes(value)} className="size-4" /> {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <input type="checkbox" name="pausesOnHolidays" defaultChecked={defaults.pausesOnHolidays} className="mt-0.5 size-4" />
          <span><strong className="block">Pause an Ferien- und Feiertagen</strong><span className="text-slate-600">
            Für Serien wie Hausaufgaben: An freien Tagen entsteht keine Aufgabe.
            {state === null ? " Wirkt erst, wenn unter Einstellungen ein Bundesland gewählt ist." : schoolHolidays[state] ? "" : " Für euer Bundesland sind bisher nur Feiertage hinterlegt."}
          </span></span>
        </label>
        <FormField label="Enddatum (optional)" name="endsAt" type="date" defaultValue={defaults.endDate} hint="Ohne Enddatum läuft die Serie weiter, bis du sie beendest." />
      </Panel>

      <div className="grid gap-4">
        <Panel title="Belohnung (optional)" bodyClassName="gap-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Drachmen" name="drachmenReward" defaultValue={defaults.drachmenReward ?? undefined} type="number" min="0" placeholder="10" hint="Punkte für Belohnungen" />
            <FormField label="XP" name="xpReward" defaultValue={defaults.xpReward ?? undefined} type="number" min="0" placeholder="5" hint="Erfahrung, wird nicht ausgegeben" />
            <FormField label="Geldbonus in €" name="moneyRewardEuro" defaultValue={centsToInput(defaults.moneyRewardCents)} inputMode="decimal" placeholder="1,50" hint="Fürs Abhaken, aufs Kinderkonto" />
            <FormField label="Badge" name="badgeRewardTitle" defaultValue={defaults.badgeRewardTitle ?? undefined} placeholder="z. B. Ordnungsheld" />
          </div>
          <IconPicker label="Badge-Icon" name="badgeRewardIcon" value={defaults.badgeRewardIcon || "🏅"} />
        </Panel>
        <Panel title="Zeit und Lohn (optional)" bodyClassName="gap-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Geschätzte Kinderzeit" name="expectedChildDurationMinutes" type="number" min="1" placeholder="30" hint="Minuten" defaultValue={defaults.expectedChildDurationMinutes ?? undefined} />
            <FormField label="Timerwarnung nach" name="timerWarningMinutes" defaultValue={defaults.timerWarningMinutes ?? undefined} type="number" min="1" placeholder="60" hint="Minuten, stoppt nicht" />
          </div>
          <PayFields mode={defaults.payMode} fixedAmount={centsToInput(defaults.fixedAmountCents)} hourlyRate={centsToInput(defaults.hourlyRateCents)} needsApproval={defaults.unpaidTimeRequiresApproval} />
        </Panel>
        <Panel title="Bestätigung">
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
            <input type="radio" name="approvalMode" value="manual" defaultChecked={defaults.requiresConfirmation ?? true} className="mt-0.5 size-4" />
            <span><strong className="block">Eltern bestätigen</strong><span className="text-slate-600">Die Belohnung wird erst danach gebucht.</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
            <input type="radio" name="approvalMode" value="auto" defaultChecked={defaults.requiresConfirmation === false} className="mt-0.5 size-4" />
            <span><strong className="block">Automatisch bestätigen</strong><span className="text-slate-600">Abhaken bucht die Belohnung sofort. Haken Betreuer ab, bestätigen bei Geldbonus trotzdem die Eltern.</span></span>
          </label>
          {showUnlock ? <>
            <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <input type="checkbox" name="requiredForUnlock" defaultChecked={defaults.requiredForUnlock} className="mt-0.5 size-4" />
              <span><strong className="block">Vor dem Freischalten nötig</strong><span className="text-slate-600">Kinder müssen die Aufgabe als erledigt melden, bevor sie sich Handyzeit oder Spiele freischalten. Eltern bestätigen sie immer selbst.</span></span>
            </label>
            <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <input type="checkbox" name="unlockNeedsConfirmation" defaultChecked={defaults.unlockNeedsConfirmation} className="mt-0.5 size-4" />
              <span><strong className="block">Freischalten erst nach Bestätigung</strong><span className="text-slate-600">Nur zusammen mit „Vor dem Freischalten nötig“. Die Meldung des Kindes reicht dann nicht.</span></span>
            </label>
          </> : <>
            {defaults.requiredForUnlock ? <input type="hidden" name="requiredForUnlock" value="on" /> : null}
            {defaults.unlockNeedsConfirmation ? <input type="hidden" name="unlockNeedsConfirmation" value="on" /> : null}
          </>}
          {showTraining ? (
            <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <input type="checkbox" name="doneByTraining" defaultChecked={defaults.doneByTraining} className="mt-0.5 size-4" />
              <span><strong className="block">Training in VeraVital erledigt die Aufgabe</strong><span className="text-slate-600">Ein Training ab 10 Minuten am selben Tag meldet sie als erledigt.</span></span>
            </label>
          ) : defaults.doneByTraining ? <input type="hidden" name="doneByTraining" value="on" /> : null}
        </Panel>
      </div>
    </div>
  );
}
