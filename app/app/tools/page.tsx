import { ChessClock } from "@/components/tools/chess-clock";
import { Stopwatch } from "@/components/tools/stopwatch";
import { PageHeader } from "@/components/ui/page";
import { buildChessPlayerOptions } from "@/lib/chess-competition";
import { db } from "@/lib/db";
import { isManagerRole } from "@/lib/family-access-policy";
import { requireFamilyContext } from "@/lib/family-context";
import { outsideFamily } from "@/lib/people";

export default async function ToolsPage() {
  const { family, role } = await requireFamilyContext();
  const canManage = isManagerRole(role);
  const people = { where: { familyId: family.id, ...outsideFamily }, orderBy: { name: "asc" }, select: { id: true, name: true } } as const;
  const [members, guests, others] = await Promise.all([
    db.familyMember.findMany({ where: { familyId: family.id, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.relationshipContact.findMany({ ...people, where: { ...people.where, playsChess: true } }),
    canManage ? db.relationshipContact.findMany({ ...people, where: { ...people.where, playsChess: false } }) : null,
  ]);

  return (
    <div className="space-y-5">
      <PageHeader title="Tools" description="Werkzeuge für Spiele und Üben." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Stopwatch />
        <ChessClock players={buildChessPlayerOptions(members, guests)} people={others} />
      </div>
    </div>
  );
}
