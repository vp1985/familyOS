import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { giftListsFor, isOwnContact, preferencesFor } from "../lib/gift-privacy";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const own = `geschenk-${randomUUID()}`;
const id = (name: string) => `${own}-${name}`;

before(async () => {
  if (skip) return;
  await db.user.create({ data: { id: own, name: "Alex", email: `${own}@example.test`, passwordHash: "x" } });
  await db.family.create({ data: { id: own, name: "Test" } });
  await db.familyMember.createMany({ data: ["alex", "bo"].map((name) => ({ id: id(name), familyId: own, name, role: "parent" as const })) });
  for (const name of ["alex", "bo", "oma"]) {
    await db.relationshipContact.create({ data: {
      id: id(`k-${name}`), familyId: own, name, createdByUserId: own, familyMemberId: name === "oma" ? null : id(name),
      giftLists: { create: { familyId: own, title: name } },
      preferences: { create: [{ familyId: own, category: "GIFT_IDEA", label: `${name}-idee` }, { familyId: own, category: "ALLERGY", label: `${name}-allergie` }] },
    } });
  }
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: own } });
    await db.user.deleteMany({ where: { id: own } });
  }
  await db.$disconnect();
});

const lists = async (familyMemberId: string | null) => (await db.relationshipGiftList.findMany({ where: { familyId: own, ...giftListsFor({ familyMemberId }) } })).map(({ title }) => title).sort();
const preferences = async (familyMemberId: string | null) => (await db.relationshipPreference.findMany({ where: { familyId: own, ...preferencesFor({ familyMemberId }) } })).map(({ label }) => label).sort();

test("nur die beschenkte Person sieht ihre Geschenklisten nicht", { skip }, async () => {
  assert.deepEqual(await lists(id("alex")), ["bo", "oma"]);
  assert.deepEqual(await lists(id("bo")), ["alex", "oma"]);
  assert.deepEqual(await lists(null), ["alex", "bo", "oma"], "ohne Profil ist niemand erkennbar");
});

test("eigene Geschenkideen bleiben verborgen, die eigene Allergie nicht", { skip }, async () => {
  assert.deepEqual(await preferences(id("alex")), ["alex-allergie", "bo-allergie", "bo-idee", "oma-allergie", "oma-idee"]);
  assert.equal((await preferences(null)).length, 6);
});

test("Kontakte ohne Profil gehören niemandem", () => {
  assert.equal(isOwnContact({ familyMemberId: null }, { familyMemberId: null }), false);
  assert.equal(isOwnContact({ familyMemberId: "a" }, { familyMemberId: "b" }), false);
  assert.equal(isOwnContact({ familyMemberId: "a" }, { familyMemberId: "a" }), true);
});
