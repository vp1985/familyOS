import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { getActiveCatalog, isCategoryActive, limitCatalog, saveUnlockModules, unlockModules } from "../lib/unlock-modules";
import { suggestedCategories } from "../lib/unlock-rules";
import { fakeCatalog, fakeToken, startFakeFamilyAccess } from "./fake-family-access";

const family = (unlockDnsEnabled: boolean, unlockPhoneEnabled: boolean) => ({ id: "f", unlockDnsEnabled, unlockPhoneEnabled });
const names = (dns: boolean, phone: boolean) => suggestedCategories(limitCatalog(fakeCatalog, unlockModules(family(dns, phone), true))).map((category) => category.name);

test("ein Modul ist nur aktiv, wenn es eingeschaltet und verbunden ist", () => {
  assert.deepEqual(unlockModules(family(true, false), true), { dns: true, phone: false, any: true });
  assert.deepEqual(unlockModules(family(false, true), true), { dns: false, phone: true, any: true });
  assert.equal(unlockModules(family(false, false), true).any, false);
  assert.equal(unlockModules(family(true, true), false).any, false);
});

test("Dienste, Geräte und Kategorien eines ausgeschalteten Moduls verschwinden", () => {
  assert.deepEqual(names(false, true), ["Handyzeit"]);
  assert.deepEqual(names(true, false), ["Social Media", "YouTube", "Filme und Serien", "PlayStation"]);
  const dns = unlockModules(family(true, false), true);
  assert.deepEqual(limitCatalog(fakeCatalog, dns).devices.map((device) => device.id), ["tablet-mika", "konsole", "tv"]);
  assert.deepEqual([limitCatalog(fakeCatalog, dns).accounts, limitCatalog(fakeCatalog, dns).devices[0].account], [[], null], "App-Limits gehören zu Family Link");
  assert.deepEqual([limitCatalog(fakeCatalog, dns).locks, limitCatalog(fakeCatalog, unlockModules(family(false, true), true)).locks], [{}, undefined], "Sperren gehören zu DNS");
  assert.deepEqual([["phone"], ["netflix"]].map((services) => isCategoryActive({ services }, dns)), [false, true]);
  assert.deepEqual(limitCatalog(fakeCatalog, unlockModules(family(true, true), true)), fakeCatalog);
});

test("nachträglich eingeschaltet: Vorschläge gibt es nur für freie Dienste", () => {
  assert.deepEqual(suggestedCategories(fakeCatalog, [{ services: ["phone"] }, { services: ["netflix", "youtube"] }]), [
    { name: "Social Media", services: ["social-media"], apps: ["com.instagram.android", "com.zhiliaoapp.musically", "com.pinterest", "com.facebook.katana"] },
    { name: "Filme und Serien", services: ["prime-video"], apps: ["com.netflix.mediaclient", "com.amazon.avod.thirdpartyclient"] }, { name: "PlayStation", services: ["playstation"], apps: [] },
  ]);
  assert.deepEqual(suggestedCategories(fakeCatalog, [{ services: [], apps: ["com.instagram.android"] }])[1].apps.length, 3, "vergebene Apps nicht doppelt");
  assert.deepEqual(suggestedCategories({ ...fakeCatalog, accounts: [] })[1].apps, [], "ohne App-Limits keine Apps");
});

test("ausgeschaltet gibt der Server nichts zum Schalten heraus", async () => {
  const fake = await startFakeFamilyAccess();
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { FAMILYOS_UNLOCK_URL: fake.url, FAMILYOS_UNLOCK_TOKEN: fakeToken });
    assert.equal(await getActiveCatalog(family(false, false)), null);
    assert.deepEqual((await getActiveCatalog(family(false, true)))?.services.map((service) => service.id), ["phone"]);
  } finally {
    for (const key of ["FAMILYOS_UNLOCK_URL", "FAMILYOS_UNLOCK_TOKEN"]) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    await fake.stop();
  }
});

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
test("die Verbindung gehört einer Familie, auch bei gleichzeitigem Einschalten", { skip }, async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const on = { unlockDnsEnabled: false, unlockPhoneEnabled: true };
  const off = { unlockDnsEnabled: false, unlockPhoneEnabled: false };
  await db.family.createMany({ data: [{ id: a, name: "A" }, { id: b, name: "B" }] });
  try {
    assert.deepEqual((await Promise.all([saveUnlockModules(a, on), saveUnlockModules(b, on)])).sort(), [false, true]);
    await db.family.updateMany({ where: { id: { in: [a, b] } }, data: off });
    assert.equal(await saveUnlockModules(a, { unlockDnsEnabled: true, unlockPhoneEnabled: false }), true);
    assert.equal(await saveUnlockModules(b, on), false);
    assert.equal((await db.family.findUniqueOrThrow({ where: { id: b } })).unlockPhoneEnabled, false);
    assert.equal(await saveUnlockModules(b, off), true, "ausschalten geht immer");
    assert.equal(await saveUnlockModules(a, { unlockDnsEnabled: true, unlockPhoneEnabled: true }), true);
    await saveUnlockModules(a, off);
    assert.equal(await saveUnlockModules(b, on), true);
  } finally {
    await db.family.deleteMany({ where: { id: { in: [a, b] } } });
    await db.$disconnect();
  }
});
