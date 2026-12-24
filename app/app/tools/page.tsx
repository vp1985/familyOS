import { ChessClock } from "@/components/tools/chess-clock";
import { Stopwatch } from "@/components/tools/stopwatch";
import { PageHeader } from "@/components/ui/page";
import { buildChessPlayerOptions } from "@/lib/chess-competition";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { requireFamilyContext } from "@/lib/family-context";

export default async function ToolsPage() {
  const { family, role } = await requireFamilyContext();
  const [members, competitionPlayers] = await Promise.all([
    db.familyMember.findMany({ where: { familyId: family.id, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.competitionPlayer.findMany({ where: { familyId: family.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader title="Tools" description="Werkzeuge für Spiele und Üben." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Stopwatch />
        <ChessClock players={buildChessPlayerOptions(members, competitionPlayers)} canAddGuests={isManagerRole(role)} />
      </div>
    </div>
  );
}
