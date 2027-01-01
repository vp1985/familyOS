-- CreateTable
CREATE TABLE "DishRating" (
    "dishId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,

    CONSTRAINT "DishRating_pkey" PRIMARY KEY ("dishId","familyMemberId")
);

-- CreateIndex
CREATE INDEX "DishRating_familyMemberId_idx" ON "DishRating"("familyMemberId");

-- AddForeignKey
ALTER TABLE "DishRating" ADD CONSTRAINT "DishRating_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DishRating" ADD CONSTRAINT "DishRating_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
