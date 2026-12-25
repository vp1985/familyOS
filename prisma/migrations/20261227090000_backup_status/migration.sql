-- CreateTable
CREATE TABLE "BackupStatus" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,

    CONSTRAINT "BackupStatus_pkey" PRIMARY KEY ("id")
);
