-- Geburtstagserinnerungen sind aus, bis jemand sie selbst einschaltet. Das gilt auch für bestehende Zugänge.
ALTER TABLE "User" ALTER COLUMN "mutedPushKinds" SET DEFAULT ARRAY['birthdays']::TEXT[];
UPDATE "User" SET "mutedPushKinds" = array_append(COALESCE("mutedPushKinds", ARRAY[]::TEXT[]), 'birthdays')
WHERE NOT ('birthdays' = ANY(COALESCE("mutedPushKinds", ARRAY[]::TEXT[])));
