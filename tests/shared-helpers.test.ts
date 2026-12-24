import assert from "node:assert/strict";
import test from "node:test";
import { canManageAccountRole, canSeeArea, homePathForRole, mayAutoConfirmTask } from "../lib/family-access-policy";
import { summarizeBudgetCategories } from "../lib/household-budget";
import { formatDue, fromWallTime, parseLocalDateTime, todayKey, toLocalDateTimeInput, toWallTime } from "../lib/local-time";
import { clearLoginAttempts, isLoginBlocked, recordFailedLogin } from "../lib/login-throttle";
import { fetchPublicText, isInternalAddress } from "../lib/safe-fetch";

test("Betreuung und Kinder sehen keine Elternbereiche", () => {
  for (const area of ["/app/finance", "/app/budget", "/app/relationships", "/app/settings", "/app/family", "/app/planning", "/app/projects", "/app/media"]) {
    assert.equal(canSeeArea("viewer", area), false);
    assert.equal(canSeeArea("child", area), false);
    assert.equal(canSeeArea("admin", area), true);
  }
  assert.equal(homePathForRole("child"), "/app/kids");
});

test("Betreuung löst beim Abhaken nie Geld aus", () => {
  assert.equal(mayAutoConfirmTask("viewer", { requiresConfirmation: false, hasMoneyReward: true }), false);
  assert.equal(mayAutoConfirmTask("viewer", { requiresConfirmation: false, hasMoneyReward: false }), true);
  assert.equal(mayAutoConfirmTask("child", { requiresConfirmation: false, hasMoneyReward: true }), true);
  assert.equal(mayAutoConfirmTask("owner", { requiresConfirmation: true, hasMoneyReward: false }), false);
});

test("nur die Gründerperson verwaltet andere Eltern-Zugänge", () => {
  assert.equal(canManageAccountRole("owner", "admin"), true);
  assert.equal(canManageAccountRole("owner", "owner"), false);
  assert.equal(canManageAccountRole("admin", "admin"), false);
  assert.equal(canManageAccountRole("admin", "viewer"), true);
  assert.equal(canManageAccountRole("viewer", "child"), false);
});

test("Ortszeit wird in Sommer- und Winterzeit richtig umgerechnet", () => {
  for (const [instant, wall] of [["2026-07-01T22:30:00.000Z", "2026-07-02T00:30:00.000Z"], ["2026-01-01T22:30:00.000Z", "2026-01-01T23:30:00.000Z"]]) {
    assert.equal(toWallTime(new Date(instant)).toISOString(), wall);
    assert.equal(fromWallTime(new Date(wall)).toISOString(), instant);
  }
  assert.equal(todayKey(new Date("2026-07-01T22:30:00.000Z")), "2026-07-02");
  assert.equal(toLocalDateTimeInput(parseLocalDateTime("2026-07-02T00:30")!), "2026-07-02T00:30");
});

test("Aufgaben ohne Uhrzeit zeigen kein 00:00", () => {
  assert.doesNotMatch(formatDue(new Date("2026-05-11T00:00:00.000Z")), /00:00/);
  assert.match(formatDue(new Date("2026-05-11T16:30:00.000Z")), /16:30/);
});

test("Anmeldung sperrt nach zehn Fehlversuchen für 15 Minuten", () => {
  const start = Date.now();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal(isLoginBlocked("test", start), false);
    recordFailedLogin("test", start);
  }
  assert.equal(isLoginBlocked("test", start), true);
  assert.equal(isLoginBlocked("anderer", start), false);
  assert.equal(isLoginBlocked("test", start + 16 * 60 * 1000), false);
  clearLoginAttempts("test");
});

test("Kalender-Links dürfen nicht ins interne Netz zeigen", async () => {
  for (const address of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1"]) assert.equal(isInternalAddress(address), true, address);
  for (const address of ["8.8.8.8", "172.32.0.1", "2a00:1450:4001::1"]) assert.equal(isInternalAddress(address), false, address);
  await assert.rejects(fetchPublicText("http://127.0.0.1:1/feed.ics"));
});

test("Budget fasst Ausgaben je Kategorie ohne Groß- und Kleinschreibung zusammen", () => {
  assert.deepEqual(summarizeBudgetCategories(
    [{ category: "Essen", amountCents: 40000, direction: "EXPENSE" }, { category: "Gehalt", amountCents: 300000, direction: "INCOME" }],
    [{ category: "essen ", amountCents: 7345, direction: "EXPENSE" }, { category: "Auto", amountCents: 5000, direction: "EXPENSE" }],
  ), [
    { category: "Essen", plannedCents: 40000, actualCents: 7345 },
    { category: "Auto", plannedCents: 0, actualCents: 5000 },
  ]);
});
