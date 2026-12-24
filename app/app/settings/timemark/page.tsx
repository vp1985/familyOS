import { Badge, Hint, PageHeader, Panel, Row } from "@/components/ui/page";
import { requireFamilyAdmin } from "@/lib/family-context";
import { TIME_MARK_IMPORT_ENABLED } from "@/lib/timemark-import";

export default async function TimeMarkSettingsPage() {
  await requireFamilyAdmin();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Einstellungen" title="TimeMark" description="Abgeschlossene TimeMark-Sitzungen später als Aufgabenzeit übernehmen." />
      <Panel title="Verknüpfung" action={<Badge tone={TIME_MARK_IMPORT_ENABLED ? "green" : "slate"}>{TIME_MARK_IMPORT_ENABLED ? "aktiv" : "noch nicht aktiv"}</Badge>} className="lg:max-w-2xl">
        <Hint>FamilyOS ist vorbereitet. TimeMark braucht dafür noch eine Anmeldung und einen Export, bis dahin lässt sich hier nichts verbinden.</Hint>
        <Row title="Nur abgeschlossene Sitzungen" detail="Eltern wählen die passende Aufgabe und geben die Zeit danach wie gewohnt frei." />
        <Row title="Kein Geld aus TimeMark" detail="Lohn und Auszahlung entstehen nur in FamilyOS." />
        <Row title="Keine Zugangsdaten" detail="FamilyOS speichert keine TimeMark-Passwörter und gleicht nicht im Hintergrund ab." />
      </Panel>
    </div>
  );
}
