-- CreateTable
CREATE TABLE "UnlockCategory" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "services" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnlockCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnlockDeviceLimit" (
    "familyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "minutesPerDay" INTEGER NOT NULL,

    CONSTRAINT "UnlockDeviceLimit_pkey" PRIMARY KEY ("familyId","deviceId")
);

-- Vorhandene Regeln behalten: Aus jeder festen Kategorie wird eine eigene mit genau diesem Dienst.
INSERT INTO "UnlockCategory" ("id", "familyId", "name", "services")
SELECT md5("familyId" || '|' || "category"), "familyId", min("categoryName"), ARRAY["category"] FROM "UnlockRule" GROUP BY "familyId", "category";

-- AlterTable
ALTER TABLE "UnlockRule" ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "durations" INTEGER[],
ADD COLUMN     "extendDurations" INTEGER[],
ADD COLUMN     "timesPerDay" INTEGER;
UPDATE "UnlockRule" SET "categoryId" = md5("familyId" || '|' || "category"), "durations" = '{15,30,45,60,90,120}', "extendDurations" = '{15,30,45,60,90,120}';
UPDATE "ScreenUnlock" SET "category" = md5("familyId" || '|' || "category") WHERE "category" IS NOT NULL;
ALTER TABLE "UnlockRule" ALTER COLUMN "categoryId" SET NOT NULL;

-- DropIndex
DROP INDEX "UnlockRule_familyMemberId_category_key";

-- AlterTable
ALTER TABLE "UnlockRule" DROP COLUMN "category",
DROP COLUMN "categoryName";

-- CreateIndex
CREATE INDEX "UnlockCategory_familyId_idx" ON "UnlockCategory"("familyId");

-- CreateIndex
CREATE INDEX "UnlockRule_categoryId_idx" ON "UnlockRule"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "UnlockRule_familyMemberId_categoryId_key" ON "UnlockRule"("familyMemberId", "categoryId");

-- AddForeignKey
ALTER TABLE "UnlockCategory" ADD CONSTRAINT "UnlockCategory_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnlockRule" ADD CONSTRAINT "UnlockRule_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "UnlockCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnlockDeviceLimit" ADD CONSTRAINT "UnlockDeviceLimit_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
