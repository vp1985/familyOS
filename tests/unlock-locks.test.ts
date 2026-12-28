import assert from "node:assert/strict";
import test from "node:test";
import { getCatalog, sendDeviceLocks } from "../lib/unlock-gateway";
import { syncDeviceLocks, wantedLocks } from "../lib/unlock-locks";
import { suggestedCategories } from "../lib/unlock-rules";
import { fakeCatalog, fakeToken, startFakeFamilyAccess } from "./fake-family-access";

const categories = [{ id: "h", services: ["phone"] }, { id: "film", services: ["netflix", "prime-video"] }, { id: "yt", services: ["youtube"] }, { id: "weg", services: ["unbekannt"] }];
const child = (...rules: [string, string[], boolean?][]) => ({ unlockRules: rules.map(([categoryId, deviceIds, locked = true]) => ({ categoryId, deviceIds, locked })) });

test("gesperrt wird, was angekreuzt ist, über alle Kinder zusammen", () => {
  const wanted = (...children: ReturnType<typeof child>[]) => wantedLocks(children, categories, fakeCatalog);
  assert.deepEqual(wanted(child(["film", ["alle-mika", "tv"]], ["yt", ["tv"]]), child(["yt", ["tv", "konsole"]])),
    { "alle-mika": ["netflix", "prime-video"], tv: ["netflix", "prime-video", "youtube"], konsole: ["youtube"] });
  assert.deepEqual(wanted(child(["film", ["tv"], false], ["h", ["handy-mika"]], ["yt", ["altes-geraet"]], ["weg", ["tv"]], ["gelöscht", ["tv"]])), {});
});

test("KI ist ein Vorschlag, sobald Family Access die Dienste kennt", () => {
  const ai = ["claude", "chatgpt"].map((id) => ({ id, name: id, kind: "service" as const }));
  const found = suggestedCategories({ ...fakeCatalog, services: [...fakeCatalog.services, ...ai] }).find((category) => category.name === "KI");
  assert.deepEqual(found?.services, ["claude", "chatgpt"]);
  assert.ok(found?.apps.includes("com.anthropic.claude"));
});

test("abgeglichen wird nur bei Abweichung, und Offenes wird gemeldet", async () => {
  const fake = await startFakeFamilyAccess();
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { FAMILYOS_UNLOCK_URL: fake.url, FAMILYOS_UNLOCK_TOKEN: fakeToken });
    const sync = async (...rules: Parameters<typeof child>) => syncDeviceLocks([child(...rules)], categories, (await getCatalog())!);
    assert.deepEqual(await sync(), []);
    assert.deepEqual(await sync(["film", ["alle-mika"]]), ["Mika, Tablet"]);
    assert.deepEqual(fake.state.locks, { "alle-mika": ["netflix", "prime-video"] });
    fake.state.locks = { "alle-mika": ["prime-video", "netflix"] };
    fake.state.reply = { status: 503, body: "{}" };
    assert.deepEqual(await sync(["film", ["alle-mika"]]), [], "andere Reihenfolge ist keine Abweichung");
    assert.deepEqual(await sync(["film", ["tv"]]), ["Mika, Tablet", "Familie, Fernseher"], "nicht übernommen");
    assert.equal(await sendDeviceLocks({}), false);
    fake.state.reply = null;
    assert.deepEqual(await syncDeviceLocks([child(["film", ["tv"]])], categories, { ...(await getCatalog())!, locks: undefined }), [], "älteres Family Access");
    assert.equal(await sendDeviceLocks({}), true);
    assert.deepEqual(fake.state.locks, {});
  } finally {
    for (const key of ["FAMILYOS_UNLOCK_URL", "FAMILYOS_UNLOCK_TOKEN"]) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    await fake.stop();
  }
});
