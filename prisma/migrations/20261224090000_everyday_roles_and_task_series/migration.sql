-- Aufgabenserien merken sich, bis wann Termine erzeugt wurden.
ALTER TABLE "TaskTemplate" ADD COLUMN "generatedUntil" TIMESTAMP(3);

-- Geschwister sehen Badges, die für die Familie freigegeben sind.
ALTER TABLE "Family" ALTER COLUMN "showPositiveBadgesToFamily" SET DEFAULT true;
UPDATE "Family" SET "showPositiveBadgesToFamily" = true;
