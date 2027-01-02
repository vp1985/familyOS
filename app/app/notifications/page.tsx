import { PushDevice } from "@/components/notifications/push-device";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/page";
import { SelectField } from "@/components/ui/form-field";
import { db } from "@/lib/db";
import { reminderOptions } from "@/lib/event-reminders";
import { requireFamilyRole } from "@/lib/family-context";
import type { PushKind } from "@/lib/push";
import { usesUnlockTasks } from "@/lib/unlock-modules";
import { savePushKindsAction } from "./actions";

const kindTexts: Record<"parent" | "child", { kind: PushKind; title: string; detail: string }[]> = {
  parent: [
    { kind: "events", title: "Termine", detail: "Alle Termine der Familie. Ganztägige am Abend davor um 18 Uhr." },
    { kind: "birthdays", title: "Geburtstage", detail: "Anfangs aus. Eine Woche vorher mit Sprung zur Geschenkliste und am Tag selbst, jeweils um 8 Uhr." },
    { kind: "work", title: "Zeiten und Auszahlungen", detail: "Ein Kind wartet auf eine Freigabe." },
    { kind: "tasks", title: "Erledigte Aufgaben", detail: "Eine Aufgabe ist abgehakt und wartet auf Bestätigung." },
    { kind: "unlocks", title: "Freischaltungen", detail: "Ein Kind hat sich etwas freigeschaltet, mit den gemeldeten Aufgaben." },
  ],
  child: [
    { kind: "events", title: "Termine", detail: "Deine und die der ganzen Familie. Ganztägige am Abend davor um 18 Uhr." },
    { kind: "work", title: "Zeiten und Auszahlungen", detail: "Deine Eltern haben geantwortet." },
    { kind: "tasks", title: "Bestätigte Aufgaben", detail: "Eine Aufgabe von dir wurde bestätigt oder ist wieder offen." },
  ],
};

export default async function NotificationsPage() {
  const context = await requireFamilyRole(["owner", "admin", "child"]);
  const { mutedPushKinds, reminderMinutes } = await db.user.findUniqueOrThrow({ where: { id: context.user.id }, select: { mutedPushKinds: true, reminderMinutes: true } });
  const showUnlock = await usesUnlockTasks(context.family);

  return (
    <div className="space-y-5">
      <PageHeader title="Mitteilungen" description="Kurze Meldungen aufs Handy oder den PC, auch wenn FamilyOS geschlossen ist." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Dieses Gerät"><PushDevice /></Panel>
        <Panel title="Worüber?">
          <form action={savePushKindsAction} className="grid gap-2">
            {kindTexts[context.role === "child" ? "child" : "parent"].map(({ kind, title, detail }) => kind === "unlocks" && !showUnlock ? (
              mutedPushKinds.includes(kind) ? null : <input key={kind} type="hidden" name="kind" value={kind} />
            ) : (
              <label key={kind} className="flex gap-3 rounded-2xl bg-slate-50 p-3 text-sm lg:rounded-xl">
                <input type="checkbox" name="kind" value={kind} defaultChecked={!mutedPushKinds.includes(kind)} className="mt-0.5 size-4 shrink-0" />
                <span><span className="block font-semibold text-slate-950">{title}</span><span className="text-slate-600">{detail}</span></span>
              </label>
            ))}
            <SelectField label="An Termine erinnern" name="reminderMinutes" defaultValue={String(reminderMinutes)}>
              {reminderOptions.map((option) => <option key={option.minutes} value={option.minutes}>{option.label}</option>)}
            </SelectField>
            <p className="px-1 text-xs text-slate-500">Gilt für alle deine Geräte. Beträge stehen nie in der Meldung.</p>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
