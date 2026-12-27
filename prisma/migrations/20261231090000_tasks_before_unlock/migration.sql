-- AlterTable
ALTER TABLE "TaskTemplate" ADD COLUMN     "requiredForUnlock" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "UnlockBridge" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3),

    CONSTRAINT "UnlockBridge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScreenUnlock" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "services" TEXT[],
    "devices" TEXT[],
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "tasksChecked" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScreenUnlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UnlockBridge_familyId_key" ON "UnlockBridge"("familyId");

-- CreateIndex
CREATE UNIQUE INDEX "UnlockBridge_tokenHash_key" ON "UnlockBridge"("tokenHash");

-- CreateIndex
CREATE INDEX "UnlockBridge_createdByUserId_idx" ON "UnlockBridge"("createdByUserId");

-- CreateIndex
CREATE INDEX "ScreenUnlock_familyId_startsAt_idx" ON "ScreenUnlock"("familyId", "startsAt");

-- CreateIndex
CREATE INDEX "ScreenUnlock_familyMemberId_idx" ON "ScreenUnlock"("familyMemberId");

-- CreateIndex
CREATE UNIQUE INDEX "ScreenUnlock_familyId_requestKey_key" ON "ScreenUnlock"("familyId", "requestKey");

-- AddForeignKey
ALTER TABLE "UnlockBridge" ADD CONSTRAINT "UnlockBridge_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnlockBridge" ADD CONSTRAINT "UnlockBridge_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreenUnlock" ADD CONSTRAINT "ScreenUnlock_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScreenUnlock" ADD CONSTRAINT "ScreenUnlock_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

