-- CreateEnum
CREATE TYPE "CalendarFrequency" AS ENUM ('daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'yearly');

-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "seriesId" TEXT;

-- CreateTable
CREATE TABLE "CalendarSeries" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "familyMemberId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "frequency" "CalendarFrequency" NOT NULL,
    "until" TIMESTAMP(3),
    "filledUntil" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarSeries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CalendarSeries_familyId_idx" ON "CalendarSeries"("familyId");

-- CreateIndex
CREATE INDEX "CalendarSeries_filledUntil_idx" ON "CalendarSeries"("filledUntil");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarEvent_seriesId_startsAt_key" ON "CalendarEvent"("seriesId", "startsAt");

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "CalendarSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarSeries" ADD CONSTRAINT "CalendarSeries_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarSeries" ADD CONSTRAINT "CalendarSeries_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarSeries" ADD CONSTRAINT "CalendarSeries_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
