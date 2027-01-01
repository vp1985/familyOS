-- AlterTable
ALTER TABLE "Family" ADD COLUMN     "breakfastTime" TEXT NOT NULL DEFAULT '07:00',
ADD COLUMN     "dinnerTime" TEXT NOT NULL DEFAULT '18:00',
ADD COLUMN     "lunchTime" TEXT NOT NULL DEFAULT '12:30';

-- AlterTable
ALTER TABLE "MealPlanEntry" ADD COLUMN     "cookMemberId" TEXT;

-- CreateIndex
CREATE INDEX "MealPlanEntry_cookMemberId_idx" ON "MealPlanEntry"("cookMemberId");

-- AddForeignKey
ALTER TABLE "MealPlanEntry" ADD CONSTRAINT "MealPlanEntry_cookMemberId_fkey" FOREIGN KEY ("cookMemberId") REFERENCES "FamilyMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;
