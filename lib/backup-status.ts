import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";

const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

export type BackupState = "disabled" | "ok" | "stale";

/** Ohne eingerichtete Sicherung, z. B. beim Entwickeln, bleibt alles still. */
export function resolveBackupState(finishedAt: Date | null, expected: boolean, now = new Date()): BackupState {
  if (!expected) return "disabled";
  return finishedAt && now.getTime() - finishedAt.getTime() <= STALE_AFTER_MS ? "ok" : "stale";
}

export async function getBackupStatus() {
  await requireFamilyAdmin();
  const status = await db.backupStatus.findUnique({ where: { id: 1 } });
  return {
    state: resolveBackupState(status?.finishedAt ?? null, process.env.FAMILYOS_BACKUP === "on"),
    finishedAt: status?.finishedAt ?? null,
    sizeBytes: status ? Number(status.sizeBytes) : null,
  };
}
