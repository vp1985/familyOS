import assert from "node:assert/strict";
import test from "node:test";
import { isActivePath, mobilePrimaryItems, navGroupsForRole } from "../components/layout/nav-items";
import type { FamilyAccessRole } from "../lib/family-access-policy";

const hrefs = (role: FamilyAccessRole, renovation = false, unlock = false) => navGroupsForRole(role, { renovation, unlock }).flatMap((group) => group.items.map((item) => item.href));

test("jede Rolle sieht in der Navigation nur ihre Bereiche", () => {
  assert.deepEqual(hrefs("viewer"), ["/app", "/app/calendar", "/app/tasks", "/app/checklists", "/app/meals", "/app/shopping", "/app/timetable", "/app/rules", "/app/tools", "/app/account"]);
  assert.deepEqual(hrefs("child"), ["/app/calendar", "/app/meals", "/app/shopping", "/app/kids", "/app/timetable", "/app/rules", "/app/rewards", "/app/work-account", "/app/tools", "/app/notifications"]);
  for (const href of ["/app/finance", "/app/budget", "/app/relationships", "/app/settings", "/app/family"]) {
    assert.ok(hrefs("owner").includes(href));
    assert.ok(hrefs("admin").includes(href));
  }
});

test("Renovierung erscheint nur, wenn das Modul aktiv ist", () => {
  assert.ok(!hrefs("owner").includes("/app/renovation"));
  assert.ok(hrefs("owner", true).includes("/app/renovation"));
  assert.ok(!hrefs("viewer", true).includes("/app/renovation"));
});

test("Freischalten erscheint nur, wenn ein Modul aktiv ist", () => {
  assert.ok(!hrefs("owner").includes("/app/unlock"));
  assert.ok(hrefs("owner", false, true).includes("/app/unlock"));
  assert.ok(!hrefs("viewer", false, true).includes("/app/unlock"));
});

test("die Handy-Leiste hat für jede Rolle vier erlaubte Ziele", () => {
  for (const role of ["owner", "admin", "viewer", "child"] as const) {
    assert.equal(mobilePrimaryItems(role, navGroupsForRole(role, { renovation: false, unlock: false })).length, 4);
  }
});

test("die Startseite ist nicht auf allen Unterseiten aktiv", () => {
  assert.equal(isActivePath("/app/tasks", "/app"), false);
  assert.equal(isActivePath("/app/tasks/new", "/app/tasks"), true);
});
