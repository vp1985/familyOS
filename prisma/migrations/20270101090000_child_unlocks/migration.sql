-- CreateEnum
CREATE TYPE "ScreenUnlockStatus" AS ENUM ('pending', 'confirmed', 'failed', 'unknown');

-- AlterTable
ALTER TABLE "FamilyMember" ADD COLUMN     "unlockFrom" TEXT NOT NULL DEFAULT '07:00',
ADD COLUMN     "unlockUntil" TEXT NOT NULL DEFAULT '20:00';

-- AlterTable
ALTER TABLE "TaskTemplate" ADD COLUMN     "unlockNeedsConfirmation" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ScreenUnlock" ADD COLUMN     "byParent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "category" TEXT,
ADD COLUMN     "deviceId" TEXT,
ADD COLUMN     "minutes" INTEGER,
ADD COLUMN     "status" "ScreenUnlockStatus" NOT NULL DEFAULT 'confirmed';

-- CreateTable
CREATE TABLE "UnlockRule" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "categoryName" TEXT NOT NULL,
    "deviceIds" TEXT[],
    "minutesPerDay" INTEGER NOT NULL,

    CONSTRAINT "UnlockRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnlockRule_familyId_idx" ON "UnlockRule"("familyId");

-- CreateIndex
CREATE UNIQUE INDEX "UnlockRule_familyMemberId_category_key" ON "UnlockRule"("familyMemberId", "category");

-- AddForeignKey
ALTER TABLE "UnlockRule" ADD CONSTRAINT "UnlockRule_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnlockRule" ADD CONSTRAINT "UnlockRule_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
