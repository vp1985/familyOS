-- AlterTable
ALTER TABLE "Family" ADD COLUMN     "unlockDnsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "unlockPhoneEnabled" BOOLEAN NOT NULL DEFAULT false;
