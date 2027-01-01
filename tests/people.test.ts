import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { memberContactRef, mergeContactIntoMember, parsePersonName, resolveContact, saveToPerson } from "../lib/people";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const own = `people-${randomUUID()}`;
const other = `${own}-2`;
const context = { family: { id: own }, user: { id: own } } as Parameters<typeof resolveContact>[0];
const form = (values: Record<string, string>) => Object.entries(values).reduce((data, [key, value]) => (data.append(key, value), data), new FormData());
const redirectsTo = (error: string) => (thrown: { digest?: string }) => Boolean(thrown.digest?.includes(`/app/x?error=${error};`));
const contact = (id: string, familyId: string, name: string, more = {}) => db.relationshipContact.create({ data: { id: `${own}-${id}`, familyId, name, createdByUserId: own, ...more } });

before(async () => {
  if (skip) return;
  await db.user.create({ data: { id: own, name: "Alex", email: `${own}@example.test`, passwordHash: "x" } });
  for (const id of [own, other]) {
    await db.family.create({ data: { id, name: "Test" } });
    await db.familyMember.create({ data: { id: `${id}-mika`, familyId: id, name: "Mika", role: "child" } });
  }
  await contact("oma", own, "Oma Inge");
  await contact("fremd", other, "Fremd");
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { in: [own, other] } } });
    await db.user.deleteMany({ where: { id: own } });
  }
  await db.$disconnect();
});

test("Namen werden aufgeräumt", () => {
  assert.equal(parsePersonName("  Oma   Inge "), "Oma Inge");
  for (const wrong of ["", " A ", "x".repeat(81), null, undefined]) assert.equal(parsePersonName(wrong), null);
});

test("eine gewählte Person wird ergänzt, ein bekannter Name nicht doppelt angelegt", { skip }, async () => {
  const save = (values: Record<string, string>) => saveToPerson(context, form(values), { playsChess: true }, "/app/x");
  await save({ contactId: `${own}-oma` });
  await save({ name: "Opa  Karl" });
  const rows = await db.relationshipContact.findMany({ where: { familyId: own }, orderBy: { name: "asc" }, select: { name: true, playsChess: true } });
  assert.deepEqual(rows, [{ name: "Oma Inge", playsChess: true }, { name: "Opa Karl", playsChess: true }]);
  await assert.rejects(save({ name: "oma inge" }), redirectsTo("person-exists"));
  await assert.rejects(save({ name: "MIKA" }), redirectsTo("person-exists"), "auch Familienmitglieder zählen");
  await assert.rejects(save({ name: "A" }), redirectsTo("invalid-name"));
  await assert.rejects(save({ contactId: `${own}-fremd` }), redirectsTo("not-found"));
  assert.equal((await db.relationshipContact.findUniqueOrThrow({ where: { id: `${own}-fremd` } })).playsChess, false);
  await save({ name: "Fremd" });
});

test("ein Familienmitglied bekommt genau einen Kontakt, fremde keinen", { skip }, async () => {
  const first = await resolveContact(context, memberContactRef(`${own}-mika`));
  const again = await resolveContact(context, memberContactRef(`${own}-mika`));
  assert.equal(first?.familyMemberId, `${own}-mika`);
  assert.equal(again?.id, first?.id);
  assert.equal(await resolveContact(context, memberContactRef(`${other}-mika`)), null);
  assert.equal(await resolveContact(context, `${own}-fremd`), null);
  await assert.rejects(saveToPerson(context, form({ contactId: first!.id }), { playsChess: true }, "/app/x"), redirectsTo("not-found"));
});

test("Zusammenführen behält Geburtstag, Vorlieben und Geschenklisten von beiden", { skip }, async () => {
  const mine = await resolveContact(context, memberContactRef(`${own}-mika`));
  const like = (contactId: string, label: string) => db.relationshipPreference.create({ data: { familyId: own, contactId, category: "FOOD", label } });
  await like(mine!.id, "Pizza");
  const double = await contact("doppelt", own, "mika ", { birthDay: 12, birthMonth: 3, birthYear: 2018, notes: "Schuhgröße 34" });
  await like(double.id, "Eis");
  await db.relationshipGiftList.create({ data: { familyId: own, contactId: double.id, title: "Geburtstag" } });

  await mergeContactIntoMember(context, double.id, "/app/x");
  const member = await db.familyMember.findUniqueOrThrow({ where: { id: `${own}-mika` }, include: { ownContact: { include: { preferences: { orderBy: { label: "asc" } }, giftLists: true } } } });
  assert.equal(member.birthday?.toISOString().slice(0, 10), "2018-03-12");
  assert.deepEqual(member.ownContact?.preferences.map(({ label }) => label), ["Eis", "Pizza"]);
  assert.deepEqual([member.ownContact?.giftLists.length, member.ownContact?.name, member.ownContact?.notes, member.ownContact?.birthDay], [1, "Mika", "Schuhgröße 34", null]);
  assert.equal(await db.relationshipContact.count({ where: { familyId: own, name: { equals: "mika", mode: "insensitive" } } }), 1);
  for (const id of ["oma", "fremd"]) await assert.rejects(mergeContactIntoMember(context, `${own}-${id}`, "/app/x"), redirectsTo("not-found"), id);
});
