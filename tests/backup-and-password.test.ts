import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import test, { after } from "node:test";
import { hashPassword, verifyPassword } from "../lib/auth-utils";
import { resolveBackupState } from "../lib/backup-status";
import { db } from "../lib/db";
import { generatePassword, resetAdultPassword } from "../lib/password-reset";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `reset-${randomUUID()}`;

after(async () => {
  if (skip) return;
  await db.family.deleteMany({ where: { id: prefix } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.$disconnect();
});

test("Sicherung gilt nach zwei Tagen als überfällig, ohne Einrichtung bleibt es still", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  assert.equal(resolveBackupState(new Date("2026-12-26T02:00:00Z"), true, now), "ok");
  assert.equal(resolveBackupState(new Date("2026-12-25T11:00:00Z"), true, now), "stale");
  assert.equal(resolveBackupState(null, true, now), "stale");
  assert.equal(resolveBackupState(null, false, now), "disabled");
});

test("erzeugte Passwörter sind lang, eindeutig lesbar und verschieden", () => {
  const passwords = Array.from({ length: 50 }, generatePassword);
  for (const password of passwords) assert.match(password, /^([a-hjkmnp-z2-9]{4}-){3}[a-hjkmnp-z2-9]{4}$/);
  assert.equal(new Set(passwords).size, 50);
});

test("Rücksetzen gibt es nur als Befehl, nicht als Server Action", () => {
  for (const path of ["lib/password-reset.ts", "scripts/reset-password.ts"]) assert.doesNotMatch(readFileSync(path, "utf8"), /["']use server["']/);
});

test("Rücksetzen ändert nur den genannten Erwachsenen und meldet dessen Geräte ab", { skip }, async () => {
  const oldHash = await hashPassword("altes-passwort");
  await db.family.create({ data: { id: prefix, name: "Reset", loginSlug: prefix } });
  for (const role of ["owner", "viewer", "child"] as const) {
    await db.user.create({
      data: {
        id: `${prefix}-${role}`, name: role, email: `${prefix}-${role}@example.test`, passwordHash: oldHash,
        familyUsers: { create: { familyId: prefix, role } },
        sessions: { create: { tokenHash: `${prefix}-${role}`, expiresAt: new Date("2100-01-01") } },
      },
    });
  }

  const result = await resetAdultPassword(` ${prefix.toUpperCase()}-OWNER@example.test `);
  assert.ok(result && !result.locked);
  const user = (role: string) => db.user.findUniqueOrThrow({ where: { id: `${prefix}-${role}` }, include: { sessions: true } });
  const owner = await user("owner");
  assert.equal(await verifyPassword(result.password, owner.passwordHash), true);
  assert.equal(await verifyPassword("altes-passwort", owner.passwordHash), false);
  assert.equal(owner.sessions.length, 0);
  assert.equal((await user("viewer")).sessions.length, 1);

  assert.equal(await resetAdultPassword(`${prefix}-child@example.test`), null);
  assert.equal((await user("child")).passwordHash, oldHash);
  assert.equal(await resetAdultPassword("gibt-es-nicht@example.test"), null);
});
