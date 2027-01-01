import assert from "node:assert/strict";
import test from "node:test";
import { dishKey, parseDish } from "@/lib/dishes";

test("gleiche Gerichte haben denselben Schlüssel", () => {
  assert.equal(dishKey("  Nudeln   mit Soße "), dishKey("nudeln mit soße"));
  assert.notEqual(dishKey("Nudeln"), dishKey("Nudelsuppe"));
});

test("parseDish räumt auf und weist leere oder zu lange Namen ab", () => {
  assert.deepEqual(parseDish({ name: " Pizza ", ingredients: " Teig\nKäse ", note: "  ", quick: "on" }), { name: "Pizza", nameKey: "pizza", ingredients: "Teig\nKäse", note: null, isQuick: true });
  assert.deepEqual(parseDish({ name: "Suppe", ingredients: null }), { name: "Suppe", nameKey: "suppe", ingredients: null, note: null, isQuick: false });
  assert.equal(parseDish({ name: " " }), null);
  assert.equal(parseDish({}), null);
  assert.equal(parseDish({ name: "x".repeat(121) }), null);
});
