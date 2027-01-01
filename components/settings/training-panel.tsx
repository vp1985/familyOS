import { connectTrainingsAction, disconnectTrainingsAction, saveTrainingPeopleAction } from "@/app/app/settings/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Badge, Panel, Row } from "@/components/ui/page";
import { iconText } from "@/lib/avatars";
import { formatInstant } from "@/lib/local-time";
import type { getTrainingSettings } from "@/lib/trainings";

export const trainingErrors: Record<string, string> = {
  key: "VeraVital nimmt den Schlüssel nicht mehr an. Bitte neu verbinden.",
  offline: "VeraVital war zuletzt nicht erreichbar. FamilyOS versucht es weiter.",
  format: "VeraVital hat unverständlich geantwortet. Vermutlich passen die Versionen nicht zusammen.",
};

export function TrainingPanel({ link, members }: NonNullable<Awaited<ReturnType<typeof getTrainingSettings>>>) {
  return (
    <Panel title="Training aus VeraVital">
      <p className="text-sm text-slate-600">Zeigt Eltern, wer diese Woche trainiert hat, und kann Aufgaben wie „Sport machen“ als erledigt melden. Der Trainingskalender zeigt Übungen, Sätze und Gewichte, speichert sie aber nicht. Kinder sehen nur ihr eigenes Training.</p>
      {link ? <>
        <Row
          title="Verbunden"
          detail={link.lastError ? trainingErrors[link.lastError] ?? trainingErrors.offline : link.lastSyncedAt ? `Zuletzt abgeglichen: ${formatInstant(link.lastSyncedAt)}` : "Noch nicht abgeglichen"}
          end={<><Badge tone={link.lastError ? "red" : "green"}>{link.lastError ? "Problem" : "aktuell"}</Badge><form action={disconnectTrainingsAction}><ConfirmButton question="Verbindung zu VeraVital trennen? Die Trainings verschwinden aus FamilyOS.">Trennen</ConfirmButton></form></>}
        />
        <form action={saveTrainingPeopleAction} className="grid gap-3">
          <p className="text-sm font-semibold text-slate-950">Wer ist wer in VeraVital?</p>
          {members.map((member) => (
            <SelectField key={member.id} label={`${iconText(member.icon) ?? "👤"} ${member.name}`} name={`person-${member.id}`} defaultValue={member.trainingPersonId ?? ""}>
              <option value="">Trainiert nicht mit</option>
              {link.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </SelectField>
          ))}
          <Button type="submit" className="justify-self-start">Zuordnung speichern</Button>
        </form>
      </> : null}
      {!link || link.lastError === "key" ? (
        <form action={connectTrainingsAction} className="grid gap-3">
          <FormField label="Schlüssel" name="token" type="password" autoComplete="off" placeholder="vv_…" required hint="Den erzeugst du in VeraVital unter „Einstellungen“ im Bereich „Familie“ mit „Mit FamilyOS verbinden“." />
          <Button type="submit" className="justify-self-start">Verbinden</Button>
        </form>
      ) : null}
    </Panel>
  );
}
