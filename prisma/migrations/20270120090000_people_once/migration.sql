-- Jeder Mensch steht nur noch einmal da: Geburtstage und Schach-Gäste ziehen in die Kontakte um.
ALTER TABLE "RelationshipContact"
  ADD COLUMN "familyMemberId" TEXT,
  ADD COLUMN "birthDay" INTEGER,
  ADD COLUMN "birthMonth" INTEGER,
  ADD COLUMN "birthYear" INTEGER,
  ADD COLUMN "playsChess" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "RelationshipContact_familyMemberId_key" ON "RelationshipContact"("familyMemberId");

ALTER TABLE "RelationshipContact" ADD CONSTRAINT "RelationshipContact_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Gleicher Name, auf beiden Seiten nur einmal vorhanden: derselbe Mensch. Alles andere wird ein eigener Kontakt.
CREATE TEMP TABLE "_match" AS
  SELECT b."id" AS "oldId", min(c."id") AS "contactId"
  FROM "Birthday" b
  JOIN "RelationshipContact" c ON c."familyId" = b."familyId" AND lower(trim(c."name")) = lower(trim(b."name"))
  WHERE (SELECT count(*) FROM "Birthday" o WHERE o."familyId" = b."familyId" AND lower(trim(o."name")) = lower(trim(b."name"))) = 1
  GROUP BY b."id" HAVING count(*) = 1;

UPDATE "RelationshipContact" c SET "birthDay" = b."day", "birthMonth" = b."month", "birthYear" = b."year"
  FROM "_match" m JOIN "Birthday" b ON b."id" = m."oldId" WHERE c."id" = m."contactId";
UPDATE "BirthdayReminder" r SET "birthdayId" = m."contactId" FROM "_match" m WHERE r."birthdayId" = m."oldId";

INSERT INTO "RelationshipContact" ("id", "familyId", "name", "relationshipType", "birthDay", "birthMonth", "birthYear", "createdByUserId", "createdAt", "updatedAt")
  SELECT b."id", b."familyId", b."name", 'OTHER', b."day", b."month", b."year", u."userId", b."createdAt", b."updatedAt"
  FROM "Birthday" b
  JOIN LATERAL (SELECT "userId" FROM "FamilyUser" WHERE "familyId" = b."familyId" ORDER BY ("role" = 'owner') DESC, "createdAt" LIMIT 1) u ON true
  WHERE b."id" NOT IN (SELECT "oldId" FROM "_match");

DROP TABLE "_match";
CREATE TEMP TABLE "_match" AS
  SELECT p."id" AS "oldId", min(c."id") AS "contactId"
  FROM "CompetitionPlayer" p
  JOIN "RelationshipContact" c ON c."familyId" = p."familyId" AND lower(trim(c."name")) = lower(trim(p."name"))
  GROUP BY p."id" HAVING count(*) = 1;

UPDATE "RelationshipContact" SET "playsChess" = true WHERE "id" IN (SELECT "contactId" FROM "_match");

INSERT INTO "RelationshipContact" ("id", "familyId", "name", "relationshipType", "playsChess", "createdByUserId", "createdAt", "updatedAt")
  SELECT p."id", p."familyId", p."name", 'OTHER', true, p."createdByUserId", p."createdAt", p."updatedAt"
  FROM "CompetitionPlayer" p WHERE p."id" NOT IN (SELECT "oldId" FROM "_match");

DROP TABLE "_match";
DROP TABLE "Birthday";
DROP TABLE "CompetitionPlayer";
