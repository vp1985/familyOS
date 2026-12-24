import assert from "node:assert/strict";
import test from "node:test";
import { canEditShoppingItem, canSeeArea } from "../lib/family-access-policy";
import { groupShoppingItems, guessShoppingSection, parseShoppingLine, parseShoppingLines } from "../lib/shopping-format";

test("Mengen werden vom Namen getrennt", () => {
  assert.deepEqual(parseShoppingLine("- 500 g Nudeln"), { name: "Nudeln", quantity: "500 g" });
  assert.deepEqual(parseShoppingLine("500g Mehl"), { name: "Mehl", quantity: "500g" });
  assert.deepEqual(parseShoppingLine("1,5 l Milch"), { name: "Milch", quantity: "1,5 l" });
  assert.deepEqual(parseShoppingLine("2 Zwiebeln"), { name: "Zwiebeln", quantity: "2" });
  assert.deepEqual(parseShoppingLine("3 Gurken"), { name: "Gurken", quantity: "3" });
  assert.deepEqual(parseShoppingLine("Eier"), { name: "Eier", quantity: null });
  assert.equal(parseShoppingLine("  "), null);
});

test("mehrere Einträge gehen per Zeile oder Komma, Kommazahlen bleiben ganz", () => {
  assert.deepEqual(parseShoppingLines("1,5 l Milch, Eier,Brot\n2 Äpfel").map((line) => line.name), ["Milch", "Eier", "Brot", "Äpfel"]);
  assert.deepEqual(parseShoppingLines("Milch, 2 Gurken").map((line) => line.name), ["Milch", "Gurken"]);
  assert.deepEqual(parseShoppingLines("200 g Käse\n100 g käse"), [{ name: "Käse", quantity: "200 g + 100 g" }]);
  assert.equal(parseShoppingLines(Array.from({ length: 80 }, (_, index) => `Ding ${index}a`).join("\n")).length, 50);
});

test("der Bereich wird aus dem Namen erkannt", () => {
  const cases = { Äpfel: "PRODUCE", Apfelsaft: "DRINKS", Tomatensauce: "PANTRY", Buttermilch: "DAIRY", Vollkornbrot: "BAKERY", Kartoffelchips: "SNACKS", Ei: "DAIRY", Reis: "PANTRY", "TK Spinat": "FROZEN", Zahnpasta: "DRUGSTORE", Müllbeutel: "HOUSEHOLD", Schraubenzieher: "OTHER" };
  for (const [name, section] of Object.entries(cases)) assert.equal(guessShoppingSection(name), section, name);
  assert.equal(guessShoppingSection("Tomaten", "1 Dose"), "PANTRY");
  assert.equal(guessShoppingSection("Tomaten", "500 g"), "PRODUCE");
});

test("Gruppen folgen dem Weg durch den Laden, leere entfallen", () => {
  assert.deepEqual(groupShoppingItems([{ section: "DRINKS" as const }, { section: "PRODUCE" as const }]).map((group) => group.key), ["PRODUCE", "DRINKS"]);
});

test("alle Rollen sehen die Liste, fremde Einträge ändern nur Eltern", () => {
  for (const role of ["owner", "admin", "viewer", "child"] as const) assert.ok(canSeeArea(role, "/app/shopping"));
  assert.ok(canEditShoppingItem("admin", "a", "b"));
  assert.ok(canEditShoppingItem("child", "a", "a"));
  assert.ok(!canEditShoppingItem("child", "a", "b"));
  assert.ok(!canEditShoppingItem("viewer", "a", "b"));
});
