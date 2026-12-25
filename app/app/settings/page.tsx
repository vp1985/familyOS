import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader, Panel, Row } from "@/components/ui/page";
import { getBackupStatus } from "@/lib/backup-status";
import { updateFamilyBadgeVisibilityAction, updateRenovationModuleSettingAction } from "@/lib/family-access";
import { requireFamilyAdmin } from "@/lib/family-context";
import { formatInstant } from "@/lib/local-time";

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
  const backup = await getBackupStatus();

  return (
    <div className="space-y-5">
      <PageHeader title="Einstellungen" description={<>Profile und Zugänge verwaltest du unter <Link href="/app/family" className="font-semibold text-emerald-700 hover:underline">Familie</Link>.</>} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Module">
          <form action={updateRenovationModuleSettingAction} className="grid gap-3">
            <Option name="renovationModuleEnabled" checked={family.renovationModuleEnabled} title="Renovierungsmodul aktivieren">Räume, Grundrisse, Material, Kosten und Renovierungsaufgaben als eigener Bereich.</Option>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
        <Panel title="Badges">
          <form action={updateFamilyBadgeVisibilityAction} className="grid gap-3">
            <Option name="showPositiveBadgesToFamily" checked={family.showPositiveBadgesToFamily} title="Badges unter Geschwistern zeigen">Ist das aus, sehen nur Eltern und das jeweilige Kind den Badge.</Option>
            <Button type="submit" className="justify-self-start">Speichern</Button>
          </form>
        </Panel>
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
