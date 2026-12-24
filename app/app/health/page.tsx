import { Badge, PageHeader, Panel, Row } from "@/components/ui/page";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";

export const dynamic = "force-dynamic";

async function isDatabaseReachable() {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    console.error("Healthcheck database error", error);
    return false;
  }
}

export default async function HealthPage() {
  await requireFamilyAdmin();
  const databaseOk = await isDatabaseReachable();

  return (
    <div className="space-y-5">
      <PageHeader title="Technischer Status" />
      <Panel className="max-w-xl">
        <Row title="App" end={<Badge tone="green">läuft</Badge>} />
        <Row title="Datenbank" end={databaseOk ? <Badge tone="green">erreichbar</Badge> : <Badge tone="red">nicht erreichbar</Badge>} />
        <Row title="Umgebung" end={<Badge>{process.env.NODE_ENV}</Badge>} />
      </Panel>
    </div>
  );
}
