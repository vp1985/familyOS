import Link from "next/link";
import { TimeMarkImportForm } from "@/components/tasks/timemark-import-form";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { requireFamilyActor, requireFamilyAdmin } from "@/lib/family-context";
import { formatWallDate } from "@/lib/local-time";
import { getTimeMarkImportData } from "@/lib/timemark-import";
import { importTimeMarkAction } from "./actions";

export default async function TimeMarkImportPage() {
  await requireFamilyAdmin();
  const { occurrences, importedIds } = await getTimeMarkImportData(await requireFamilyActor());
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Arbeitskonto"
        title="Zeiten aus TimeMark"
        description="Abgeschlossene Sitzungen einer Aufgabe zuordnen. Bezahlte Zeiten gibst du danach wie gewohnt frei."
        actions={<Button asChild variant="secondary"><Link href="/app/work-account">Zurück</Link></Button>}
      />
      <TimeMarkImportForm
        action={importTimeMarkAction}
        importedIds={importedIds}
        tasks={occurrences.map((occurrence) => ({
          id: occurrence.id,
          person: occurrence.member.name,
          label: occurrence.dueAt ? `${occurrence.titleSnapshot} (${formatWallDate(occurrence.dueAt)})` : occurrence.titleSnapshot,
        }))}
      />
    </div>
  );
}
