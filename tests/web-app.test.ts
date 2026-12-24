import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import manifest from "../app/manifest";
import { canSeeArea } from "../lib/family-access-policy";

test("Manifest erfüllt die Bedingungen für die Installation", () => {
  const { icons = [], display, start_url } = manifest();
  assert.equal(display, "standalone");
  assert.equal(start_url, "/app");
  for (const size of ["192x192", "512x512"]) assert.ok(icons.some((icon) => icon.sizes === size && icon.purpose !== "maskable"));
  assert.ok(icons.some((icon) => icon.purpose === "maskable"));
});

test("alle Symbole sind vorhanden", () => {
  const { icons = [], shortcuts = [] } = manifest();
  for (const icon of [...icons, ...shortcuts.flatMap((shortcut) => shortcut.icons ?? [])]) assert.ok(existsSync(`public${icon.src}`), icon.src);
});

test("Schnellzugriffe öffnen nur Bereiche, die alle Rollen sehen", () => {
  for (const shortcut of manifest().shortcuts ?? []) {
    for (const role of ["viewer", "child"] as const) assert.ok(canSeeArea(role, shortcut.url), shortcut.url);
  }
});

test("der Service Worker speichert nur die Offline-Seite", () => {
  const source = readFileSync("public/sw.js", "utf8");
  assert.ok(existsSync("public/offline.html"));
  assert.doesNotMatch(source, /cache\.put|addAll/);
});
