import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("form fields do not overflow on narrow mobile cards", () => {
  const formField = readFileSync("components/ui/form-field.tsx", "utf8");

  assert.match(formField, /min-w-0/);
  assert.match(formField, /w-full/);
});
