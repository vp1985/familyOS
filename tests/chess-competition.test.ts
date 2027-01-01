import assert from "node:assert/strict";
import test from "node:test";
import { buildChessPlayerOptions, CHESS_RESULT_OPTIONS } from "../lib/chess-competition";

test("buildChessPlayerOptions keeps family members and guests separate", () => {
  const options = buildChessPlayerOptions(
    [{ id: "m1", name: "Vale" }],
    [{ id: "p1", name: "Gast" }],
  );

  assert.deepEqual(options, [
    { id: "guest:p1", name: "Gast", source: "guest" },
    { id: "family:m1", name: "Vale", source: "family" },
  ]);
});

test("chess result options include all requested outcomes", () => {
  assert.deepEqual(CHESS_RESULT_OPTIONS.map((option) => option.label), [
    "Weiß gewonnen",
    "Schwarz gewonnen",
    "Remis",
    "abgebrochen / nicht gewertet",
  ]);
});
