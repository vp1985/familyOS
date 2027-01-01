-- AlterTable
ALTER TABLE "Dish" ADD COLUMN     "categories" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Schon übernommene Vorschläge bekommen ihre Kategorien.
UPDATE "Dish" SET "categories" = ARRAY['pasta', 'meat'] WHERE "nameKey" IN ('spaghetti bolognese', 'spaghetti carbonara');
UPDATE "Dish" SET "categories" = ARRAY['pasta', 'meatless'] WHERE "nameKey" IN ('nudeln mit tomatensoße');
UPDATE "Dish" SET "categories" = ARRAY['pasta', 'oven', 'meat'] WHERE "nameKey" IN ('lasagne', 'nudelauflauf mit schinken');
UPDATE "Dish" SET "categories" = ARRAY['pasta', 'oven', 'meatless'] WHERE "nameKey" IN ('gemüselasagne');
UPDATE "Dish" SET "categories" = ARRAY['soup', 'meat'] WHERE "nameKey" IN ('kartoffelsuppe mit würstchen', 'linseneintopf', 'chili con carne');
UPDATE "Dish" SET "categories" = ARRAY['soup', 'meatless'] WHERE "nameKey" IN ('kürbissuppe', 'tomatensuppe');
UPDATE "Dish" SET "categories" = ARRAY['meatless', 'sweet'] WHERE "nameKey" IN ('pfannkuchen', 'kaiserschmarrn', 'milchreis');
UPDATE "Dish" SET "categories" = ARRAY['oven', 'meat'] WHERE "nameKey" IN ('pizza vom blech', 'flammkuchen', 'hähnchenschenkel mit ofengemüse', 'gefüllte paprika');
UPDATE "Dish" SET "categories" = ARRAY['meat'] WHERE "nameKey" IN ('hähnchenschnitzel mit kartoffelecken', 'chicken nuggets mit gurkensalat', 'hähnchen-curry mit reis', 'geschnetzeltes mit champignons', 'frikadellen mit kartoffelpüree', 'bratwurst mit kartoffelsalat', 'gulasch', 'wraps mit hähnchen');
UPDATE "Dish" SET "categories" = ARRAY['oven', 'fish'] WHERE "nameKey" IN ('ofenlachs mit brokkoli');
UPDATE "Dish" SET "categories" = ARRAY['fish'] WHERE "nameKey" IN ('fischstäbchen mit kartoffelpüree und spinat');
UPDATE "Dish" SET "categories" = ARRAY['oven', 'meatless'] WHERE "nameKey" IN ('ofenkartoffeln mit kräuterquark');
UPDATE "Dish" SET "categories" = ARRAY['meatless'] WHERE "nameKey" IN ('gemüsepfanne mit reis', 'pilzrisotto');
