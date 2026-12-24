-- TimeMark kennt keine einzelnen Nutzer. Die Person ergibt sich aus der gewählten Aufgabe,
-- jede Sitzung wird pro Familie höchstens einmal übernommen.
DROP TRIGGER "TimeMarkImportReceipt_family_reference_guard" ON "TimeMarkImportReceipt";
DROP FUNCTION "validateTimeMarkImportReceiptFamilyReference"();

ALTER TABLE "TimeMarkImportReceipt" DROP CONSTRAINT "TimeMarkImportReceipt_timeMarkUserLinkId_fkey";
DROP INDEX "TimeMarkImportReceipt_timeMarkUserLinkId_externalImportRefe_key";
ALTER TABLE "TimeMarkImportReceipt" DROP COLUMN "timeMarkUserLinkId";
CREATE UNIQUE INDEX "TimeMarkImportReceipt_familyId_externalImportReference_key" ON "TimeMarkImportReceipt"("familyId", "externalImportReference");

DROP TABLE "TimeMarkUserLink";
DROP FUNCTION "validateTimeMarkUserLinkFamilyReference"();
