-- CreateEnum
CREATE TYPE "ShoppingSection" AS ENUM ('PRODUCE', 'BAKERY', 'MEAT', 'DAIRY', 'FROZEN', 'PANTRY', 'SNACKS', 'DRINKS', 'DRUGSTORE', 'HOUSEHOLD', 'OTHER');

-- AlterTable
ALTER TABLE "MealPlanEntry" ADD COLUMN     "ingredients" TEXT,
ADD COLUMN     "ingredientsListedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ShoppingItem" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" TEXT,
    "section" "ShoppingSection" NOT NULL DEFAULT 'OTHER',
    "mealPlanEntryId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "checkedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShoppingItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShoppingItem_familyId_checkedAt_idx" ON "ShoppingItem"("familyId", "checkedAt");

-- CreateIndex
CREATE INDEX "ShoppingItem_createdByUserId_idx" ON "ShoppingItem"("createdByUserId");

-- CreateIndex
CREATE INDEX "ShoppingItem_checkedByUserId_idx" ON "ShoppingItem"("checkedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "ShoppingItem_mealPlanEntryId_name_key" ON "ShoppingItem"("mealPlanEntryId", "name");

-- AddForeignKey
ALTER TABLE "ShoppingItem" ADD CONSTRAINT "ShoppingItem_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingItem" ADD CONSTRAINT "ShoppingItem_mealPlanEntryId_fkey" FOREIGN KEY ("mealPlanEntryId") REFERENCES "MealPlanEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingItem" ADD CONSTRAINT "ShoppingItem_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingItem" ADD CONSTRAINT "ShoppingItem_checkedByUserId_fkey" FOREIGN KEY ("checkedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

