import assert from "node:assert/strict";
import test from "node:test";
import { dishCategories, matchesDishSearch, parseCategories } from "@/lib/dish-categories";
import { dishKey, isQuick, parseDish, parseServings, recipeOptions, scaleIngredients, textLines } from "@/lib/dish-input";
import { isPopular, parseRating, ratingSummary } from "@/lib/dish-ratings";
import { canRateForMember } from "@/lib/family-access-policy";
import { parseShoppingLines } from "@/lib/shopping-format";
import { starterRecipes } from "@/lib/starter-recipes";

test("gleiche Gerichte haben denselben Schlüssel", () => {
  assert.equal(dishKey("  Nudeln   mit Soße "), dishKey("nudeln mit soße"));
  assert.notEqual(dishKey("Nudeln"), dishKey("Nudelsuppe"));
});

test("parseDish räumt auf", () => {
  const empty = { ingredients: null, note: null, minutes: null, link: null, categories: [], steps: null, thermomixSteps: null, airfryerSteps: null };
  assert.deepEqual(parseDish({ name: " Pizza ", ingredients: " Teig\r\nKäse ", note: "  ", servings: "4", minutes: "", link: "" }), { ...empty, name: "Pizza", nameKey: "pizza", ingredients: "Teig\nKäse", servings: 4 });
  assert.deepEqual(parseDish({ name: "Suppe", servings: "2", minutes: "25", link: "https://example.org/suppe", steps: "Kochen." }), { ...empty, name: "Suppe", nameKey: "suppe", servings: 2, minutes: 25, link: "https://example.org/suppe", steps: "Kochen." });
});

test("parseDish weist falsche Angaben ab", () => {
  const valid = { name: "Pizza", servings: "4" };
  assert.ok(parseDish(valid));
  for (const wrong of [{ name: " " }, { name: "x".repeat(121) }, { servings: "0" }, { servings: "51" }, { servings: undefined }, { minutes: "-5" }, { minutes: "abc" }, { link: "javascript:alert(1)" }, { link: "data:text/html,x" }, { link: "beispiel" }]) {
    assert.equal(parseDish({ ...valid, ...wrong }), null, JSON.stringify(wrong));
  }
});

test("Zutaten werden umgerechnet, Zeilen ohne Menge bleiben", () => {
  const scale = (line: string, from = 4, to = 6) => scaleIngredients(line, from, to);
  assert.equal(scale("500 g Nudeln\nSalz\n2 Eier"), "750 g Nudeln\nSalz\n3 Eier");
  assert.equal(scale("1,2 l Brühe"), "1,8 l Brühe");
  assert.equal(scale("1.000 g Kartoffeln"), "1500 g Kartoffeln");
  assert.equal(scale("1/2 Zwiebel", 4, 8), "1 Zwiebel");
  assert.equal(scale("1 1/2 TL Salz", 4, 8), "3 TL Salz");
  assert.equal(scale("½ Bund Petersilie", 4, 2), "0,25 Bund Petersilie");
  assert.equal(scale("2-3 Möhren", 4, 8), "4-6 Möhren");
  assert.equal(scale("ca. 200 ml Milch", 4, 2), "ca. 100 ml Milch");
  assert.equal(scale("1 Prise Salz", 4, 1), "0,25 Prise Salz");
  assert.equal(scale("333 g Mehl", 4, 4), "333 g Mehl", "gleiche Portionen ändern nichts");
  assert.equal(scale("70 % Schokolade"), "70 % Schokolade");
});

test("umgerechnete Zutaten bleiben für die Einkaufsliste lesbar", () => {
  assert.deepEqual(parseShoppingLines(scaleIngredients("1 Zwiebel\n300 ml Milch\n2-3 Möhren", 4, 6)), [{ name: "Zwiebel", quantity: "1,5" }, { name: "Milch", quantity: "450 ml" }, { name: "Möhren", quantity: "3-4,5" }]);
});

test("Portionen und schnelle Gerichte", () => {
  assert.deepEqual(["1", "50", "0", "51", "4.5", "", null].map(parseServings), [1, 50, null, null, null, null, null]);
  assert.deepEqual([null, 30, 31].map((minutes) => isQuick({ minutes })), [false, true, false]);
});

test("Vorschläge sind vollständig, eindeutig und umrechenbar", () => {
  assert.ok(starterRecipes.length >= 30);
  assert.equal(new Set(starterRecipes.map(({ key }) => key)).size, starterRecipes.length);
  for (const { key, ...recipe } of starterRecipes) {
    const parsed = parseDish({ ...recipe, servings: 4 });
    assert.equal(parsed?.nameKey, key);
    assert.ok(textLines(recipe.steps).length >= 3, recipe.name);
    for (const line of textLines(recipe.ingredients)) assert.match(line, /^\d/, `${recipe.name}: ${line}`);
    assert.equal(parseShoppingLines(recipe.ingredients).length, textLines(recipe.ingredients).length, recipe.name);
    for (const line of parseShoppingLines(recipe.ingredients)) assert.ok(line.quantity, `${recipe.name}: ${line.name}`);
  }
});

test("Kategorien: nur bekannte, jede einmal", () => {
  assert.deepEqual(parseCategories(["meat", "x", "pasta", "meat", null]), ["pasta", "meat"]);
  assert.deepEqual(parseDish({ name: "Pizza", servings: "4", categories: ["oven", "<b>"] })?.categories, ["oven"]);
});

test("Suche findet Name, Zutaten und Kategorie", () => {
  const dish = { name: "Hähnchen-Curry", ingredients: "300 g Reis\n400 ml Soße", categories: ["meat"] };
  for (const query of ["", "  ", "curry", "HÄHNCHEN", "hahnchen", "reis curry", "sosse", "fleisch"]) assert.ok(matchesDishSearch(dish, query), query);
  for (const query of ["nudeln", "curry nudeln", "fleischlos"]) assert.ok(!matchesDishSearch(dish, query), query);
});

test("Vorschläge haben passende Kategorien", () => {
  for (const { name, categories, ingredients } of starterRecipes) {
    assert.deepEqual(parseCategories(categories), categories, name);
    const kinds = categories.filter((key) => ["meat", "fish", "meatless"].includes(key));
    assert.equal(kinds.length, 1, name);
    const hasMeatOrFish = /(?<!ge)hack|speck|schinken|würst|salami|hähnchen|schwein|rinder|fisch|lachs/i.test(ingredients);
    assert.equal(hasMeatOrFish, kinds[0] !== "meatless", name);
  }
  assert.equal(new Set(dishCategories.map(({ key }) => key)).size, dishCategories.length);
});

test("Bewertungen: Eingabe, Zusammenfassung, beliebt", () => {
  const rated = (...values: number[]) => values.map((rating) => ({ rating }));
  assert.deepEqual(["0", "1", "3", "4", "-1", "1.5", "", null].map(parseRating), [0, 1, 3, null, null, null, null, null]);
  assert.equal(ratingSummary(rated(1, 3, 3)), "😋 2 · 👎 1");
  assert.equal(ratingSummary([]), "");
  assert.deepEqual([rated(), rated(2), rated(3, 1), rated(3, 3, 1)].map(isPopular), [false, false, false, true]);
});

test("wer für wen bewerten darf", () => {
  assert.ok(canRateForMember("owner", null, "a") && canRateForMember("admin", "b", "a") && canRateForMember("child", "a", "a"));
  assert.ok(!canRateForMember("child", "b", "a") && !canRateForMember("child", null, "a") && !canRateForMember("viewer", "a", "a"));
});

test("ausgeschaltete Küchengeräte", () => {
  const keys = (dish: Parameters<typeof recipeOptions>[0], disabled: string[]) => {
    const { usable, missing } = recipeOptions(dish, disabled);
    return [usable.map(({ key }) => key), missing.map(({ key }) => key)];
  };
  assert.deepEqual(keys({ steps: "a", thermomixSteps: "b" }, []), [["standard", "thermomix"], []]);
  assert.deepEqual(keys({ steps: "a", thermomixSteps: "b" }, ["thermomix"]), [["standard"], []]);
  assert.deepEqual(keys({ thermomixSteps: "b", airfryerSteps: "c" }, ["thermomix"]), [["airfryer"], []]);
  assert.deepEqual(keys({ thermomixSteps: "b" }, ["thermomix"]), [[], ["thermomix"]]);
  assert.deepEqual(keys({}, ["thermomix"]), [[], []]);
});
