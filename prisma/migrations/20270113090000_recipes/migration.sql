-- AlterTable
ALTER TABLE "Dish" ADD COLUMN     "airfryerSteps" TEXT,
ADD COLUMN     "link" TEXT,
ADD COLUMN     "minutes" INTEGER,
ADD COLUMN     "servings" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN     "steps" TEXT,
ADD COLUMN     "thermomixSteps" TEXT;

-- „Schnell“ ergibt sich jetzt aus der Dauer.
UPDATE "Dish" SET "minutes" = 30 WHERE "isQuick";
ALTER TABLE "Dish" DROP COLUMN "isQuick";

-- AlterTable
ALTER TABLE "MealPlanEntry" ADD COLUMN     "servings" INTEGER;
