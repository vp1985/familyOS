-- AlterTable
ALTER TABLE "FamilyMember" ADD COLUMN     "unlockAccount" TEXT;

-- AlterTable
ALTER TABLE "ScreenUnlock" ADD COLUMN     "apps" TEXT[];

-- AlterTable
ALTER TABLE "UnlockCategory" ADD COLUMN     "apps" TEXT[];

-- AlterTable
ALTER TABLE "UnlockRule" ADD COLUMN     "baseMinutes" INTEGER NOT NULL DEFAULT 0;

