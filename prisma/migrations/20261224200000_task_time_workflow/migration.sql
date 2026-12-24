-- CreateEnum
CREATE TYPE "TaskTimeReviewStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED', 'RETURNED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TaskTimeEventType" ADD VALUE 'CORRECTED';
ALTER TYPE "TaskTimeEventType" ADD VALUE 'MIDNIGHT_STOP';

-- DropIndex
DROP INDEX "WorkAccountEntry_taskTimeEntryId_key";

-- AlterTable
ALTER TABLE "TaskTimeEntry" ADD COLUMN     "correctedWorkedSeconds" INTEGER,
ADD COLUMN     "reviewStatus" "TaskTimeReviewStatus" NOT NULL DEFAULT 'NOT_REQUIRED';

-- CreateTable
CREATE TABLE "TaskReferenceRun" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "steps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "taskTemplateId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskReferenceRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskReferenceRun_familyId_startedAt_idx" ON "TaskReferenceRun"("familyId", "startedAt");

-- CreateIndex
CREATE INDEX "TaskReferenceRun_taskTemplateId_idx" ON "TaskReferenceRun"("taskTemplateId");

-- CreateIndex
CREATE INDEX "WorkAccountEntry_taskTimeEntryId_idx" ON "WorkAccountEntry"("taskTimeEntryId");

-- AddForeignKey
ALTER TABLE "TaskReferenceRun" ADD CONSTRAINT "TaskReferenceRun_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskReferenceRun" ADD CONSTRAINT "TaskReferenceRun_taskTemplateId_fkey" FOREIGN KEY ("taskTemplateId") REFERENCES "TaskTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskReferenceRun" ADD CONSTRAINT "TaskReferenceRun_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Pro Person läuft höchstens eine Zeitmessung.
CREATE UNIQUE INDEX "TaskTimeEntry_one_active_per_child" ON "TaskTimeEntry"("childId") WHERE "status" IN ('RUNNING', 'PAUSED');

-- Pro Elternteil läuft höchstens ein Probelauf.
CREATE UNIQUE INDEX "TaskReferenceRun_one_active_per_user" ON "TaskReferenceRun"("createdByUserId") WHERE "endedAt" IS NULL;

-- Eine Zeit wird genau einmal gutgeschrieben; Korrekturen sind eigene Ausgleichsbuchungen.
CREATE UNIQUE INDEX "WorkAccountEntry_one_credit_per_time_entry" ON "WorkAccountEntry"("taskTimeEntryId") WHERE "source" = 'TASK_TIME';

-- Auszahlungen sind immer positiv.
ALTER TABLE "WorkPayoutRequest" ADD CONSTRAINT "WorkPayoutRequest_amount_positive" CHECK ("amountCents" > 0);

-- Gebuchte Beträge sind unveränderlich.
CREATE OR REPLACE FUNCTION "preventWorkAccountEntryMutation"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."amountCents" IS DISTINCT FROM OLD."amountCents"
    OR NEW."balanceAfterCents" IS DISTINCT FROM OLD."balanceAfterCents"
    OR NEW."childId" IS DISTINCT FROM OLD."childId"
    OR NEW."familyId" IS DISTINCT FROM OLD."familyId"
    OR NEW."source" IS DISTINCT FROM OLD."source"
    OR NEW."taskTimeEntryId" IS DISTINCT FROM OLD."taskTimeEntryId"
    OR NEW."payoutRequestId" IS DISTINCT FROM OLD."payoutRequestId"
  THEN
    RAISE EXCEPTION 'WorkAccountEntry records are append-only'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "WorkAccountEntry_append_only_guard"
BEFORE UPDATE ON "WorkAccountEntry"
FOR EACH ROW EXECUTE FUNCTION "preventWorkAccountEntryMutation"();
