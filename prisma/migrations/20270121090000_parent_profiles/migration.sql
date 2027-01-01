-- Elternzugänge mit ihrem Profil verbinden, wenn der Name auf beiden Seiten genau einmal vorkommt. Alles andere verbinden Eltern von Hand.
WITH "account" AS (
  SELECT fu."id", fu."familyId", lower(trim(u."name")) AS "name", count(*) OVER (PARTITION BY fu."familyId", lower(trim(u."name"))) AS "same"
  FROM "FamilyUser" fu JOIN "User" u ON u."id" = fu."userId"
  WHERE fu."role" IN ('owner', 'admin') AND fu."familyMemberId" IS NULL
), "profile" AS (
  SELECT m."id", m."familyId", lower(trim(m."name")) AS "name", count(*) OVER (PARTITION BY m."familyId", lower(trim(m."name"))) AS "same"
  FROM "FamilyMember" m
  WHERE m."role" = 'parent' AND m."archivedAt" IS NULL AND NOT EXISTS (SELECT 1 FROM "FamilyUser" x WHERE x."familyMemberId" = m."id")
)
UPDATE "FamilyUser" fu SET "familyMemberId" = p."id"
FROM "account" a JOIN "profile" p ON p."familyId" = a."familyId" AND p."name" = a."name"
WHERE fu."id" = a."id" AND a."same" = 1 AND p."same" = 1;
