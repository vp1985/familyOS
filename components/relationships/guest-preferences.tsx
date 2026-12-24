import { cn } from "@/lib/utils";
import { preferenceCategoryLabel } from "@/lib/relationships";
import type { buildProjectGuestPreferenceSummary } from "@/lib/projects";

function sentimentLabel(sentiment: string) {
  if (sentiment === "LIKES") return "mag";
  if (sentiment === "DISLIKES") return "mag nicht";
  return "Hinweis";
}

/** Vorlieben und Allergien der Gäste als Einkaufshilfe. */
export function GuestPreferences({ groups }: { groups: ReturnType<typeof buildProjectGuestPreferenceSummary> }) {
  return groups.map((group) => (
    <div key={group.category} className="grid gap-1.5">
      <h4 className="text-sm font-semibold">{preferenceCategoryLabel(group.category)}</h4>
      {group.entries.map((entry) => (
        <p key={`${entry.sentiment}-${entry.label}`} className={cn("rounded-xl px-3 py-2 text-sm", entry.isSafetyHint ? "bg-rose-50 text-rose-900" : "bg-slate-50 text-slate-700")}>
          <strong>{entry.label}</strong> · {sentimentLabel(entry.sentiment)} · {entry.contactNames.join(", ")}
        </p>
      ))}
    </div>
  ));
}
