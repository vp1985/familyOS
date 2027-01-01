CREATE TABLE "SchoolDay" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bring" TEXT,

    CONSTRAINT "SchoolDay_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SchoolDay_familyMemberId_weekday_key" ON "SchoolDay"("familyMemberId", "weekday");
CREATE INDEX "SchoolDay_familyId_weekday_idx" ON "SchoolDay"("familyId", "weekday");
ALTER TABLE "SchoolDay" ADD CONSTRAINT "SchoolDay_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SchoolDay" ADD CONSTRAINT "SchoolDay_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
