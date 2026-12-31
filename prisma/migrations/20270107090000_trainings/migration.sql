-- AlterTable
ALTER TABLE "FamilyMember" ADD COLUMN     "trainingPersonId" TEXT;

-- AlterTable
ALTER TABLE "TaskTemplate" ADD COLUMN     "doneByTraining" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TrainingLink" (
    "familyId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "people" JSONB NOT NULL,
    "lastSyncedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingLink_pkey" PRIMARY KEY ("familyId")
);

-- CreateTable
CREATE TABLE "Training" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "minutes" INTEGER NOT NULL,
    "handledAt" TIMESTAMP(3),

    CONSTRAINT "Training_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Training_familyId_externalId_key" ON "Training"("familyId", "externalId");

-- CreateIndex
CREATE INDEX "Training_familyId_endedAt_idx" ON "Training"("familyId", "endedAt");

-- CreateIndex
CREATE INDEX "Training_familyMemberId_endedAt_idx" ON "Training"("familyMemberId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "FamilyMember_familyId_trainingPersonId_key" ON "FamilyMember"("familyId", "trainingPersonId");

-- AddForeignKey
ALTER TABLE "TrainingLink" ADD CONSTRAINT "TrainingLink_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Training" ADD CONSTRAINT "Training_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Training" ADD CONSTRAINT "Training_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
