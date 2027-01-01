import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { linkParentProfile, NEW_PROFILE } from "../lib/parent-profiles";
import { renameMember } from "../lib/people";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `eltern-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const account = (name: string) => db.familyUser.findFirstOrThrow({ where: { userId: id(name) }, include: { member: true, user: true } });
const link = async (name: string, choice: string) => linkParentProfile(await account(name), choice);
const names = async (name: string) => { const { member, user } = await account(name); return [member?.name ?? null, user.name]; };

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  for (const [name, family] of [["Alex", "fam1"], ["Bo", "fam1"], ["Fremd", "fam2"]]) {
    await db.user.create({ data: { id: id(name), name, email: `${id(name)}@example.test`, passwordHash: "x", familyUsers: { create: { familyId: id(family), role: "admin" } } } });
  }
  await db.familyMember.createMany({ data: [
    { id: id("papa"), familyId: id("fam1"), name: "Papa", role: "parent" },
    { id: id("bo"), familyId: id("fam1"), name: "bo", role: "parent" },
    { id: id("kind"), familyId: id("fam1"), name: "Mika", role: "child" },
    { id: id("weg"), familyId: id("fam1"), name: "Weg", role: "parent", archivedAt: new Date() },
    { id: id("fremdes"), familyId: id("fam2"), name: "Fremdes", role: "parent" },
  ] });
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  }
  await db.$disconnect();
});

test("nur freie Elternprofile der eigenen Familie lassen sich verbinden", { skip }, async () => {
  for (const wrong of ["kind", "weg", "fremdes", "gibtsnicht"]) assert.equal(await link("Alex", id(wrong)), false, wrong);
  assert.deepEqual(await names("Alex"), [null, "Alex"]);
  assert.equal(await link("Alex", id("papa")), true);
  assert.deepEqual(await names("Alex"), ["Papa", "Papa"], "der Name kommt aus dem Profil");
  assert.equal(await link("Bo", id("papa")), false, "schon vergeben");
  assert.equal(await link("Alex", id("papa")), true, "nochmal dasselbe ändert nichts");
});

test("ein neues Profil nutzt ein freies mit gleichem Namen, sonst entsteht eins", { skip }, async () => {
  assert.equal(await link("Bo", NEW_PROFILE), true);
  assert.equal((await account("Bo")).familyMemberId, id("bo"));
  assert.equal(await link("Fremd", NEW_PROFILE), true);
  const { member } = await account("Fremd");
  assert.deepEqual([member?.name, member?.role, member?.familyId], ["Fremd", "parent", id("fam2")]);
  assert.ok(member?.color);
});

test("umbenannt werden Profil, Kontakt und Zugang zusammen", { skip }, async () => {
  await db.relationshipContact.create({ data: { familyId: id("fam1"), familyMemberId: id("papa"), name: "Papa", createdByUserId: id("Alex") } });
  await db.$transaction(renameMember(id("papa"), "Valentin"));
  assert.deepEqual(await names("Alex"), ["Valentin", "Valentin"]);
  assert.equal((await db.relationshipContact.findUniqueOrThrow({ where: { familyMemberId: id("papa") } })).name, "Valentin");
  assert.equal(await link("Alex", ""), true);
  assert.deepEqual(await names("Alex"), [null, "Valentin"]);
  assert.ok(await db.familyMember.findUnique({ where: { id: id("papa") } }), "das Profil bleibt");
});
