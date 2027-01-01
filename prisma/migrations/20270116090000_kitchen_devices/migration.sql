-- AlterTable
ALTER TABLE "Family" ADD COLUMN     "disabledDevices" TEXT[] DEFAULT ARRAY[]::TEXT[];
