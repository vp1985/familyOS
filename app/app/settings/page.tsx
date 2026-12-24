import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/page";
import { updateFamilyBadgeVisibilityAction, updateRenovationModuleSettingAction } from "@/lib/family-access";
import { requireFamilyAdmin } from "@/lib/family-context";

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
      </div>
      <Link href="/app/settings/timemark" className="mr-6 text-sm font-semibold text-emerald-700 hover:underline">TimeMark-Verknüpfung (vorbereitet)</Link>
      <Link href="/app/health" className="text-sm font-semibold text-emerald-700 hover:underline">Technischer Status</Link>
    </div>
  );
}
