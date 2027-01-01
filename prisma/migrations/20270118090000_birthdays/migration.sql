-- Geburtstage von Menschen ohne eigenes Profil. Das Jahr ist oft unbekannt.
CREATE TABLE "Birthday" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Birthday_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Birthday_familyId_idx" ON "Birthday"("familyId");

ALTER TABLE "Birthday" ADD CONSTRAINT "Birthday_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
