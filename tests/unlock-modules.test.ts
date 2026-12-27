import assert from "node:assert/strict";
import test from "node:test";
import { getActiveCatalog, isCategoryActive, limitCatalog, unlockModules } from "../lib/unlock-modules";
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
  assert.deepEqual([["phone"], ["netflix"]].map((services) => isCategoryActive({ services }, dns)), [false, true]);
  assert.deepEqual(limitCatalog(fakeCatalog, unlockModules(family(true, true), true)), fakeCatalog);
});

test("nachträglich eingeschaltet: Vorschläge gibt es nur für freie Dienste", () => {
  assert.deepEqual(suggestedCategories(fakeCatalog, [{ services: ["phone"] }, { services: ["netflix", "youtube"] }]), [
    { name: "Social Media", services: ["social-media"] }, { name: "Filme und Serien", services: ["prime-video"] }, { name: "PlayStation", services: ["playstation"] },
  ]);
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
