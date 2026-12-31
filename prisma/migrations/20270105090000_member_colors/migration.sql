-- Bisher bekam jedes Kind dieselbe Farbe, sichtbar oder wählbar war sie nie. Jetzt eine eigene je Person.
-- Reihenfolge wie in lib/member-colors.ts.
UPDATE "FamilyMember" AS member
SET "color" = (ARRAY['blue', 'orange', 'violet', 'rose', 'cyan', 'fuchsia', 'lime', 'slate'])[((ranked.position - 1) % 8 + 1)::int]
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "familyId" ORDER BY "archivedAt" IS NOT NULL, "createdAt", "id") AS position
  FROM "FamilyMember"
) AS ranked
WHERE ranked."id" = member."id";
