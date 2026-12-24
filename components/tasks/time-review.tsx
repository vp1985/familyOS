import { correctTimeAction, reviewTimeAction } from "@/app/app/work-account/actions";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";

type Entry = { id: string; status: string; reviewStatus: string; workedMinutes: number };

const reviewLabels: Record<string, string> = { NOT_REQUIRED: "erfasst", PENDING: "wartet auf Freigabe", APPROVED: "freigegeben", REJECTED: "abgelehnt", RETURNED: "bitte korrigieren" };

export function timeStatusLabel(entry: { status: string; reviewStatus: string }) {
  if (entry.status === "RUNNING") return "läuft";
  if (entry.status === "PAUSED") return "Pause";
  if (entry.status === "CANCELLED") return "abgebrochen";
  return reviewLabels[entry.reviewStatus] ?? entry.reviewStatus;
}

/** Freigeben, Zurückgeben, Ablehnen und Korrigieren. Kinder sehen nur die Korrektur einer zurückgegebenen Zeit. */
export function TimeReviewActions({ entry, canManage, path }: { entry: Entry; canManage: boolean; path: string }) {
  if (entry.status !== "COMPLETED") return null;
  const open = entry.reviewStatus !== "APPROVED" && entry.reviewStatus !== "NOT_REQUIRED";
  const mayCorrect = canManage || entry.reviewStatus === "RETURNED";
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {canManage && open ? (
        <form action={reviewTimeAction.bind(null, path, entry.id, "APPROVED")}><Button type="submit" size="sm">Freigeben</Button></form>
      ) : null}
      {mayCorrect ? (
        <Drawer label="Korrigieren" title="Zeit korrigieren" size="sm" variant="secondary">
          <form action={correctTimeAction.bind(null, path, entry.id)} className="grid gap-4">
            <FormField label="Gearbeitete Minuten" name="minutes" type="number" min="0" max="1440" defaultValue={entry.workedMinutes} required />
            <FormField label="Grund" name="reason" minLength={3} placeholder="z. B. Pause vergessen" required />
            <p className="text-sm text-slate-500">{entry.reviewStatus === "APPROVED" ? "Die Zeit ist schon gebucht. Der Unterschied wird als eigene Korrekturbuchung ergänzt." : "Die gemessene Zeit bleibt im Verlauf sichtbar."}</p>
            <Button type="submit">Korrektur speichern</Button>
          </form>
        </Drawer>
      ) : null}
      {canManage && open ? (
        <Drawer label="Ablehnen" title="Zeit nicht freigeben" size="sm" variant="ghost">
          <form action={reviewTimeAction.bind(null, path, entry.id, null)} className="grid gap-4">
            <FormField label="Grund" name="reason" minLength={3} required />
            <div className="grid grid-cols-2 gap-2">
              <Button type="submit" name="decision" value="RETURNED">Zur Korrektur zurück</Button>
              <Button type="submit" name="decision" value="REJECTED" variant="danger">Ablehnen</Button>
            </div>
          </form>
        </Drawer>
      ) : null}
    </div>
  );
}
