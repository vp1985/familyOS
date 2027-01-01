import Link from "next/link";
import { Badge, Panel, Row } from "@/components/ui/page";
import { MemberName } from "@/components/ui/member-icon";
import type { NextSchool } from "@/lib/timetable";

/** Heutiger oder morgiger Schultag. Ohne Schule erscheint nichts. */
export function SchoolPanel({ entries, showNames }: { entries: NextSchool; showNames: boolean }) {
  if (entries.length === 0) return null;
  return (
    <Panel title="Schule" action={<Link href="/app/timetable" className="text-sm font-semibold text-emerald-700 hover:underline">Stundenplan</Link>}>
      {entries.map(({ member, when, startTime, endTime, subjects, bring }) => (
        <Row
          key={member.id}
          title={showNames ? <MemberName member={member} /> : when === "heute" ? "Heute" : "Morgen"}
          detail={<>{subjects.join(", ")}{bring ? <span className="mt-0.5 block font-semibold text-amber-800">🎒 {bring}</span> : null}</>}
          end={<Badge tone={when === "heute" ? "green" : "slate"}>{showNames ? `${when} ` : ""}{startTime}–{endTime}</Badge>}
        />
      ))}
    </Panel>
  );
}
