-- CreateTable
CREATE TABLE "BoardDevice" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoardDevice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BoardDevice_tokenHash_key" ON "BoardDevice"("tokenHash");

-- CreateIndex
CREATE INDEX "BoardDevice_familyId_idx" ON "BoardDevice"("familyId");

-- CreateIndex
CREATE INDEX "BoardDevice_createdByUserId_idx" ON "BoardDevice"("createdByUserId");

-- AddForeignKey
ALTER TABLE "BoardDevice" ADD CONSTRAINT "BoardDevice_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardDevice" ADD CONSTRAINT "BoardDevice_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

