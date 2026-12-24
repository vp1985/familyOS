import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { homePathForRole } from "@/lib/family-access-policy";
import { requireFamilyContext } from "@/lib/family-context";

export default async function NoAccessPage() {
  const context = await requireFamilyContext();
  return (
    <div className="mx-auto max-w-lg">
      <EmptyState
        title="Kein Zugriff"
        description="Dieser Bereich ist für deinen Zugang nicht freigegeben."
        action={<Button asChild><Link href={homePathForRole(context.role)}>Zur Startseite</Link></Button>}
      />
    </div>
  );
}
