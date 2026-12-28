import assert from "node:assert/strict";
import test from "node:test";
import { appUsage, syncAppLimits, wantedLimits } from "../lib/unlock-apps";
import { getCatalog, type Catalog } from "../lib/unlock-gateway";
import { appChoices, parseCategory } from "../lib/unlock-rules";
import { fakeCatalog, fakeToken, startFakeFamilyAccess } from "./fake-family-access";

const INSTA = "com.instagram.android", YOUTUBE = "com.google.android.youtube";
const categories = [{ id: "social", name: "Social Media", services: ["social-media"], apps: [INSTA, "com.pinterest"] }, { id: "yt", name: "YouTube", services: ["youtube"], apps: [YOUTUBE] }, { id: "ps", name: "PlayStation", services: ["playstation"], apps: [] }];
const rule = (categoryId: string, deviceIds: string[], baseMinutes = 0) => ({ categoryId, deviceIds, baseMinutes });
const mika = (...unlockRules: ReturnType<typeof rule>[]) => ({ unlockAccount: "konto-mika", unlockRules });

test("Limits gibt es nur mit Regel, Konto und eigenem Gerät", () => {
  const wanted = (...children: Parameters<typeof wantedLimits>[0]) => wantedLimits(children, categories, fakeCatalog)["konto-mika"];
  assert.deepEqual(wanted(mika(rule("social", ["tablet-mika", "tv"]), rule("ps", ["tablet-mika"]))), { [INSTA]: 0, "com.pinterest": 0 });
  assert.deepEqual(wanted(mika(rule("yt", ["tablet-mika"], 10))), { [YOUTUBE]: 10 });
  assert.deepEqual(wanted(mika(rule("yt", ["alle-mika"]))), { [YOUTUBE]: 0 }, "alle Geräte des Kindes");
  assert.deepEqual(wanted(mika(rule("yt", ["tv"]))), {}, "sonst ließe es sich nie anheben");
  assert.deepEqual(wanted({ ...mika(rule("social", ["tablet-mika"])), unlockAccount: null }, { ...mika(rule("social", ["tablet-mika"])), unlockAccount: "konto-weg" }), {});
});

test("die Nutzung zählt je Kategorie", () => {
  assert.deepEqual(appUsage(categories, fakeCatalog.accounts[0]), [{ id: "social", name: "Social Media", today: 12, week: 90 }, { id: "yt", name: "YouTube", today: 0, week: 30 }]);
  assert.deepEqual(appUsage(categories, undefined), []);
});

test("Apps einer Kategorie: nur Paketnamen, nicht für Handyzeit, ohne App-Limits unverändert", () => {
  const parse = (service: string, apps: string[], catalog: Catalog = fakeCatalog) => {
    const data = new FormData();
    data.append("name", "x"); data.append("service", service);
    for (const app of apps) data.append("app", app);
    return parseCategory(data, catalog);
  };
  assert.deepEqual(parse("social-media", [INSTA, INSTA])?.apps, [INSTA]);
  assert.equal(parse("social-media", ["instagram"]), null);
  assert.deepEqual(parse("phone", [INSTA])?.apps, []);
  assert.deepEqual(parse("social-media", [INSTA], { ...fakeCatalog, accounts: [] }), { name: "x", services: ["social-media"] });
  assert.deepEqual(appChoices(fakeCatalog, ["com.pinterest"]).map((app) => app.label), ["Instagram", "Pinterest", "Rechner", "YouTube"]);
});

test("abgeglichen wird nur bei Abweichung, und Offenes wird gemeldet", async () => {
  const fake = await startFakeFamilyAccess();
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { FAMILYOS_UNLOCK_URL: fake.url, FAMILYOS_UNLOCK_TOKEN: fakeToken });
    const sync = async (...rules: ReturnType<typeof rule>[]) => syncAppLimits([mika(...rules)], categories, (await getCatalog())!);
    assert.deepEqual(await sync(), []);
    assert.deepEqual(fake.state.limits, {}, "nichts zu tun");
    assert.deepEqual(await sync(rule("yt", ["tablet-mika"])), ["Mika"]);
    assert.deepEqual(fake.state.limits, { "konto-mika": { [YOUTUBE]: 0 } });
    fake.state.reply = { status: 503, body: "{}" };
    assert.deepEqual(await sync(rule("yt", ["tablet-mika"])), [], "stimmt schon, also nicht gesendet");
    assert.deepEqual(await sync(rule("yt", ["tablet-mika"], 5)), ["Mika"]);
    assert.deepEqual(fake.state.limits, { "konto-mika": { [YOUTUBE]: 0 } });
    fake.state.reply = null;
    await sync();
    assert.deepEqual(fake.state.limits, { "konto-mika": {} });
  } finally {
    for (const key of ["FAMILYOS_UNLOCK_URL", "FAMILYOS_UNLOCK_TOKEN"]) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    await fake.stop();
  }
});
