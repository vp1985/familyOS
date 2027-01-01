import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { colorOf, familyColor, memberColorKeys, memberColors, nextMemberColor, parseMemberColor } from "@/lib/member-colors";

test("neue Personen bekommen zuerst freie Farben", () => {
  const used: string[] = [];
  for (let index = 0; index < memberColorKeys.length; index += 1) used.push(nextMemberColor(used));
  assert.equal(new Set(used).size, memberColorKeys.length);
  assert.equal(nextMemberColor(used), "blue");
  assert.equal(nextMemberColor(["orange", null, "emerald"]), "blue");
  assert.equal(nextMemberColor(["blue"]), "orange");
});

test("ohne Person oder mit unbekannter Farbe gilt die Familienfarbe", () => {
  assert.equal(colorOf(null), familyColor);
  assert.equal(colorOf({ color: "emerald" }), familyColor);
  assert.equal(colorOf({ color: "rose" }), memberColors.rose);
  assert.equal(parseMemberColor("bg-red-500"), null);
});

test("die Migration vergibt die ersten Farben in derselben Reihenfolge", () => {
  const sql = readFileSync("prisma/migrations/20270105090000_member_colors/migration.sql", "utf8");
  const colors = /ARRAY\[([^\]]+)\]/.exec(sql)?.[1].match(/\w+/g);
  assert.deepEqual(colors, memberColorKeys.slice(0, 8));
});
