import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormField, SelectField } from "@/components/ui/form-field";
import { Badge, PageHeader, Panel, Row } from "@/components/ui/page";
import { TrainingPanel } from "@/components/settings/training-panel";
import { UnlockBridgePanel } from "@/components/settings/unlock-bridge";
import { deleteBoardDeviceAction, disconnectUnlockBridgeAction, releaseBoardDeviceAction } from "@/app/app/settings/actions";
import { getBackupStatus } from "@/lib/backup-status";
import { getBoardDevices } from "@/lib/board";
import { updateFamilyBadgeVisibilityAction, updateHolidayStateAction, updateMealTimesAction, updateModuleSettingsAction } from "@/lib/family-access";
import { requireFamilyAdmin } from "@/lib/family-context";
import { holidayStates } from "@/lib/holidays";
import { formatInstant } from "@/lib/local-time";
import { getTrainingSettings } from "@/lib/trainings";
import { gatewayConfig } from "@/lib/unlock-gateway";
import { unlockModules } from "@/lib/unlock-modules";
import { getUnlockBridge } from "@/lib/unlocks";

function Option({ name, checked, title, children }: { name: string; checked: boolean; title: string; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-0.5 size-4" />
      <span><strong className="block text-slate-950">{title}</strong>{children}</span>
    </label>
  );
}

export default async function SettingsPage() {
  const { family } = await requireFamilyAdmin();
  const [backup, boards, bridge, training] = await Promise.all([getBackupStatus(), getBoardDevices(family.id), getUnlockBridge(family.id), getTrainingSettings(family.id)]);

  const unlockHint = gatewayConfig() ? null : " Erscheint erst, wenn Family Access verbunden ist.";

  return (
    <div className="space-y-5">
      <PageHeader title="Einstellungen" description={<>Profile und Zugänge verwaltest du unter <Link href="/app/family" className="font-semibold text-emerald-700 hover:underline">Familie</Link>.</>} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Module">
          <form action={updateModuleSettingsAction} className="grid gap-3">
            <Option name="renovationModuleEnabled" checked={family.renovationModuleEnabled} title="Renovierungsmodul aktivieren">Räume, Grundrisse, Material, Kosten und Renovierungsaufgaben als eigener Bereich.</Option>
            <Option name="unlockPhoneEnabled" checked={family.unlockPhoneEnabled} title="Family Link: Handyzeit freischalten">Kinder und Eltern verlängern die Handyzeit. Dazu kommen Limits für einzelne Apps.{unlockHint}</Option>
            <Option name="unlockDnsEnabled" checked={family.unlockDnsEnabled} title="DNS: Internetdienste freischalten">Zum Beispiel Social Media, YouTube oder Spiele, je Gerät.{unlockHint}</Option>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
        <Panel title="Badges">
          <form action={updateFamilyBadgeVisibilityAction} className="grid gap-3">
            <Option name="showPositiveBadgesToFamily" checked={family.showPositiveBadgesToFamily} title="Badges unter Geschwistern zeigen">Ist das aus, sehen nur Eltern und das jeweilige Kind den Badge.</Option>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
        <Panel title="Feiertage und Schulferien">
          <form action={updateHolidayStateAction} className="grid gap-3">
            <SelectField label="Bundesland" name="holidayState" defaultValue={family.holidayState ?? ""} hint="Zeigt gesetzliche Feiertage in Kalender, Essensplan, Startseite und Familientafel. Schulferien gibt es bisher nur für Niedersachsen. Aufgabenserien können an diesen Tagen pausieren.">
              <option value="">Keine Feiertage anzeigen</option>
              {Object.entries(holidayStates).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </SelectField>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
        <Panel title="Essenszeiten">
          <form action={updateMealTimesAction} className="grid gap-3">
            <p className="text-sm text-slate-600">Der Essensplan warnt, wenn die kochende Person in der Stunde davor oder beim Essen einen Termin hat.</p>
            <div className="grid grid-cols-3 gap-3">
              <FormField label="Frühstück" name="breakfastTime" type="time" defaultValue={family.breakfastTime} required />
              <FormField label="Mittag" name="lunchTime" type="time" defaultValue={family.lunchTime} required />
              <FormField label="Abendessen" name="dinnerTime" type="time" defaultValue={family.dinnerTime} required />
            </div>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
        <Panel title="Familientafel" action={<a href="/tafel" className="text-sm font-semibold text-emerald-700 hover:underline">Ansehen</a>}>
          <p className="text-sm text-slate-600">Zeigt auf einem gemeinsamen Tablet oder Fernseher den Tag der ganzen Familie. Jeder sieht dort alle Termine und Aufgaben und darf abhaken. Geld, Punkte, Folgen und Aufgaben aus Planungen fehlen.</p>
          {boards.map((board) => (
            <Row key={board.id} title={board.name} detail={`Zuletzt aktiv: ${formatInstant(board.lastSeenAt)}`} end={<form action={deleteBoardDeviceAction.bind(null, board.id)}><ConfirmButton question={`${board.name} entfernen? Das Gerät zeigt die Tafel dann nicht mehr.`}>Entfernen</ConfirmButton></form>} />
          ))}
          <form action={releaseBoardDeviceAction} className="grid gap-3">
            <FormField label="Name für dieses Gerät" name="name" placeholder="Tablet Küche" minLength={2} maxLength={40} hint="Mach das direkt auf dem Tablet oder Fernseher. Du wirst dort abgemeldet, das Gerät zeigt danach nur noch die Tafel." required />
            <ConfirmButton variant="primary" size="md" className="justify-self-start" question="Dieses Gerät zur Familientafel machen? Du wirst hier abgemeldet.">Dieses Gerät zur Tafel machen</ConfirmButton>
          </form>
        </Panel>
        {bridge || unlockModules(family).any ? <Panel title="Freigabe-Assistent">
          <p className="text-sm text-slate-600">Fragt Kinder vor dem Freischalten nach ihren Aufgaben und meldet jede Freischaltung hierher. Er sieht nur Aufgaben mit „Vor dem Freischalten nötig“ und darf sie abhaken, nicht bestätigen.</p>
          {bridge ? <Row title="Verbunden" detail={bridge.lastSeenAt ? `Zuletzt aktiv: ${formatInstant(bridge.lastSeenAt)}` : "Hat sich noch nicht gemeldet"} end={<form action={disconnectUnlockBridgeAction}><ConfirmButton question="Verbindung trennen? Der Assistent fragt dann keine Aufgaben mehr ab.">Trennen</ConfirmButton></form>} /> : null}
          <UnlockBridgePanel connected={Boolean(bridge)} />
        </Panel> : null}
        {training ? <TrainingPanel {...training} /> : null}
        {backup.state !== "disabled" ? (
          <Panel title="Datensicherung">
            <Row
              title={backup.finishedAt ? `Zuletzt am ${formatInstant(backup.finishedAt)}` : "Noch keine Sicherung"}
              detail={backup.sizeBytes !== null ? `${Math.max(1, Math.round(backup.sizeBytes / 1024)).toLocaleString("de-DE")} KB, jede Nacht auf dem NAS` : "Jede Nacht auf dem NAS"}
              end={backup.state === "ok" ? <Badge tone="green">aktuell</Badge> : <Badge tone="red">überfällig</Badge>}
            />
          </Panel>
        ) : null}
      </div>
      <Link href="/app/health" className="text-sm font-semibold text-emerald-700 hover:underline">Technischer Status</Link>
    </div>
  );
}
