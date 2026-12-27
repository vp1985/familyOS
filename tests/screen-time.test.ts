import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { db } from "../lib/db";
import { fromWallTime, wallNow } from "../lib/local-time";
import { notifyUnlock } from "../lib/push-events";
import { savePushDevice, type PushMessage } from "../lib/push";
import { carryOutUnlock, currentStatus, minutesUntilClosed, parseUnlockRules, reserveUnlock, type UnlockRequest } from "../lib/screen-time";
import { gatewayConfig, getCatalog, sendUnlock, type UnlockOutcome } from "../lib/unlock-gateway";
import { getTodayUnlocks, getUnlockTasks, reportTasksDone } from "../lib/unlocks";
import { fakeCatalog, fakeToken, startFakeFamilyAccess } from "./fake-family-access";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `screen-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
/** Uhrzeit der Familie am heutigen Tag. */
const at = (clock: string) => fromWallTime(new Date(`${wallNow().toISOString().slice(0, 10)}T${clock}:00.000Z`));
const NOON = at("12:00");
const later = (minutes: number) => new Date(NOON.getTime() + minutes * 60_000);
const child = { familyId: id("fam1"), childMemberId: id("mika") };
const parent = { familyId: id("fam1"), childMemberId: null };
const phone: UnlockRequest = { childId: id("mika"), category: "phone", device: "handy-mika", minutes: 30 };
const gaming: UnlockRequest = { childId: id("mika"), category: "Gaming", device: "konsole", minutes: 30 };
const ask = async (input: Partial<UnlockRequest> = {}, now = NOON, actor: typeof child | typeof parent = child) => {
  const result = await reserveUnlock(actor, { ...phone, ...input }, fakeCatalog, now);
  return "error" in result ? result.error : "ok";
};
const reserved = async (input: UnlockRequest = phone, now = NOON, actor: typeof child | typeof parent = child) => {
  const result = await reserveUnlock(actor, input, fakeCatalog, now);
  assert.ok("id" in result, JSON.stringify(result));
  return result.id;
};
const finish = (unlockId: string, outcome: UnlockOutcome) => carryOutUnlock(unlockId, async () => outcome);
const rule = (category: string, deviceIds: string[], minutesPerDay: number) => ({ familyId: id("fam1"), familyMemberId: id("mika"), category, categoryName: category, deviceIds, minutesPerDay });

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: [
    { id: id("mika"), familyId: id("fam1"), name: "Mika", role: "child" }, { id: id("lina"), familyId: id("fam1"), name: "Lina", role: "child" },
    { id: id("alt"), familyId: id("fam1"), name: "Alt", role: "child", archivedAt: new Date() }, { id: id("fremd"), familyId: id("fam2"), name: "Fremd", role: "child" },
  ] });
  await db.user.create({ data: { id: id("alex"), name: "alex", email: `${id("alex")}@example.test`, passwordHash: "x", familyUsers: { create: { familyId: id("fam1"), role: "owner" } }, sessions: { create: { id: id("s"), tokenHash: id("s"), expiresAt: new Date(Date.now() + 600_000) } } } });
  await savePushDevice(id("s"), { endpoint: `https://fcm.googleapis.com/fcm/send/${id("alex")}`, p256dh: "x", auth: "x" });
  await db.taskTemplate.createMany({ data: [
    { id: id("t-ja"), familyId: id("fam1"), title: "x", category: "x", createdByUserId: id("alex"), requiredForUnlock: true },
    { id: id("t-eltern"), familyId: id("fam1"), title: "x", category: "x", createdByUserId: id("alex"), requiredForUnlock: true, unlockNeedsConfirmation: true },
  ] });
});

beforeEach(async () => {
  if (skip) return;
  await db.screenUnlock.deleteMany({ where: { familyId: { startsWith: prefix } } });
  await db.taskOccurrence.deleteMany({ where: { familyId: id("fam1") } });
  await db.unlockRule.deleteMany({ where: { familyId: id("fam1") } });
  await db.unlockRule.createMany({ data: [rule("phone", ["handy-mika"], 60), rule("Gaming", ["konsole"], 60)] });
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  }
  await db.$disconnect();
});

test("Kinder bekommen nur erlaubte Kategorien, Geräte und Dauern", { skip }, async () => {
  assert.equal(await ask({ category: "YouTube" }), "unlock-not-allowed");
  assert.equal(await ask({ category: "YouTube", device: "konsole" }), "unlock-not-allowed");
  for (const bad of [{ minutes: 45 }, { minutes: NaN }, { minutes: -30 }, { device: "konsole" }, { category: "alles" }, { device: "" }]) assert.equal(await ask(bad), "invalid");
  await db.unlockRule.updateMany({ where: { familyMemberId: id("mika"), category: "phone" }, data: { deviceIds: ["anderes"] } });
  assert.equal(await ask(), "unlock-not-allowed");
  assert.equal(await ask({}, NOON, { ...child, childMemberId: id("lina") }), "unlock-not-allowed", "ohne Regel nichts");
});

test("ein Kind kann nur für sich selbst freischalten, fremde und archivierte Profile gehen nie", { skip }, async () => {
  const unlock = await db.screenUnlock.findUniqueOrThrow({ where: { id: await reserved({ ...phone, childId: id("lina") }) } });
  assert.equal(unlock.familyMemberId, id("mika"));
  for (const childId of [id("fremd"), id("alt"), "", "gibt-es-nicht"]) assert.equal(await ask({ childId }, NOON, parent), "invalid-child");
  assert.equal(await ask({}, NOON, { ...child, childMemberId: id("fremd") }), "invalid-child");
});

test("das Tageslimit gilt je Kategorie, auch bei gleichzeitigen Anfragen", { skip }, async () => {
  await db.unlockRule.updateMany({ where: { familyMemberId: id("mika"), category: "phone" }, data: { minutesPerDay: 30 } });
  // Eine andere Verbindung hält das Profil fest. Ohne Sperre würden die Anfragen daran vorbeilaufen.
  const waiting: Promise<string>[] = [];
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "FamilyMember" WHERE "id" = ${id("mika")} FOR UPDATE`;
    waiting.push(ask(), ask(), ask());
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await tx.screenUnlock.count({ where: { familyMemberId: id("mika") } }), 0);
  });
  assert.equal((await Promise.all(waiting)).filter((result) => result === "ok").length, 1);
  await db.screenUnlock.updateMany({ where: { familyMemberId: id("mika") }, data: { status: "confirmed" } });
  assert.equal(await ask({ minutes: 15 }), "unlock-limit");
  assert.equal(await ask(gaming), "ok", "andere Kategorie hat eigenes Limit");
  assert.equal(await ask({}, new Date(NOON.getTime() + 24 * 3_600_000)), "ok", "am nächsten Tag wieder");
});

test("Handyzeit lässt sich verlängern, ein laufender Dienst nicht doppelt buchen", { skip }, async () => {
  await finish(await reserved(), { status: "confirmed", endsAt: later(30) });
  assert.equal(await ask({}, later(5)), "ok");
  await finish(await reserved(gaming), { status: "confirmed", endsAt: later(30) });
  assert.equal(await ask(gaming, later(5)), "unlock-running");
  assert.equal(await ask(gaming, later(31)), "ok");
});

test("nur ein sicherer Fehlschlag gibt Minuten zurück, Unklares sperrt eine zweite Sendung", { skip }, async () => {
  assert.equal(await finish(await reserved({ ...phone, minutes: 60 }), { status: "failed" }), false);
  const second = await reserved({ ...phone, minutes: 30 });
  assert.equal(await ask({}, later(1)), "unlock-unclear", "läuft noch");
  assert.equal(await carryOutUnlock(second, async () => { throw new Error("Zeitüberschreitung"); }), true);
  assert.equal(await ask({}, later(1)), "unlock-unclear");
  assert.equal(await ask({ minutes: 60 }, later(31)), "unlock-limit", "Unklares zählt mit");
  assert.equal(await ask({ minutes: 30 }, later(31)), "ok");
  const sent: string[] = [];
  await carryOutUnlock(second, async (order) => { sent.push(order.key); return { status: "failed" }; });
  assert.deepEqual(sent, [], "wird nie ein zweites Mal gesendet");
});

test("nach einem Neustart mittendrin gilt der Ausgang als unklar", () => {
  assert.equal(currentStatus({ status: "pending", createdAt: NOON }, later(1)), "pending");
  assert.equal(currentStatus({ status: "pending", createdAt: NOON }, later(5)), "unknown");
  assert.equal(currentStatus({ status: "confirmed", createdAt: NOON }, later(5)), "confirmed");
});

test("die Freischaltung muss vor „Schluss um“ enden", { skip }, async () => {
  assert.equal(await ask({}, at("06:59")), "unlock-hours");
  assert.equal(await ask({}, at("07:00")), "ok");
  assert.equal(await ask(gaming, at("19:31")), "unlock-hours");
  assert.equal(await ask(gaming, at("19:30")), "ok");
  const window = { unlockFrom: "07:00", unlockUntil: "20:00" };
  assert.deepEqual(["06:59", "07:00", "19:59", "20:00", "23:00"].map((clock) => minutesUntilClosed(window, at(clock))), [0, 780, 1, 0, 0]);
});

test("offene Aufgaben sperren, bei wichtigen erst die Bestätigung der Eltern öffnet", { skip }, async () => {
  const task = (name: string, taskTemplateId: string) => db.taskOccurrence.create({ data: { id: id(name), familyId: id("fam1"), taskTemplateId: id(taskTemplateId), familyMemberId: id("mika"), titleSnapshot: name } });
  await task("tisch", "t-ja");
  await task("zimmer", "t-eltern");
  assert.equal(await ask(), "unlock-tasks");
  await reportTasksDone({ familyId: id("fam1"), userId: id("alex") }, id("mika"), [id("tisch"), id("zimmer")]);
  assert.deepEqual((await getUnlockTasks(id("fam1"), id("mika")))?.map((entry) => [entry.title, entry.waiting]), [["zimmer", true]]);
  assert.equal(await ask(), "unlock-tasks");
  await db.taskOccurrence.update({ where: { id: id("zimmer") }, data: { status: "confirmed" } });
  assert.equal(await ask(), "ok");
  await db.taskOccurrence.update({ where: { id: id("tisch") }, data: { status: "open", doneAt: null } });
  assert.equal(await ask(gaming), "unlock-tasks", "„Stimmt nicht“ sperrt wieder");
});

test("Eltern schalten ohne Aufgaben, Limit und Uhrzeit frei, das Limit des Kindes bleibt", { skip }, async () => {
  await db.taskOccurrence.create({ data: { id: id("offen"), familyId: id("fam1"), taskTemplateId: id("t-ja"), familyMemberId: id("mika"), titleSnapshot: "offen" } });
  const unlockId = await reserved({ ...phone, minutes: 120 }, at("06:00"), parent);
  assert.equal(await ask({}, at("06:01"), parent), "unlock-unclear", "Doppelklick");
  assert.equal(await finish(unlockId, { status: "confirmed", endsAt: at("08:00") }), false, "Eltern melden sich nichts selbst");
  assert.deepEqual(await getTodayUnlocks(id("fam1")), []);
  await db.taskOccurrence.deleteMany({ where: { familyId: id("fam1") } });
  assert.equal(await ask({ minutes: 60 }), "ok");
});

test("Eltern erfahren von Bestätigtem und Unklarem, nicht von Fehlschlägen", { skip }, async () => {
  const messages: PushMessage[] = [];
  const unlockId = await reserved(phone, new Date(Math.max(at("07:00").getTime(), Math.min(Date.now(), at("19:00").getTime()))));
  assert.equal(await carryOutUnlock(unlockId, async () => ({ status: "unknown" })), true);
  await notifyUnlock(id("fam1"), unlockId, async (_, payload) => { messages.push(JSON.parse(payload)); });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].title, "Mika: Handyzeit, 30 Min.");
  assert.match(messages[0].body, /Noch nicht bestätigt\. Keine Aufgaben nötig$/);
});

test("Regeln: leer heißt nicht erlaubt, Minuten brauchen ein passendes Gerät", () => {
  const form = (entries: [string, string][]) => { const data = new FormData(); for (const [key, value] of [["unlockFrom", "08:00"], ["unlockUntil", "19:30"], ...entries]) data.append(key, value); return data; };
  assert.deepEqual(parseUnlockRules(form([["minutes|phone", "45"], ["device|phone", "handy-mika"], ["minutes|Gaming", ""], ["device|Gaming", "konsole"], ["minutes|YouTube", "0"]]), fakeCatalog),
    { unlockFrom: "08:00", unlockUntil: "19:30", rules: [{ category: "phone", categoryName: "Handyzeit", deviceIds: ["handy-mika"], minutesPerDay: 45 }] });
  for (const bad of [[["minutes|phone", "45"]], [["minutes|phone", "45"], ["device|phone", "konsole"]], [["minutes|phone", "481"], ["device|phone", "handy-mika"]], [["minutes|phone", "-5"]], [["minutes|phone", "viel"]]] as [string, string][][]) assert.equal(parseUnlockRules(form(bad), fakeCatalog), null);
  const hours = form([]); hours.set("unlockUntil", "07:00");
  assert.equal(parseUnlockRules(hours, fakeCatalog), null);
});

test("die Verbindung braucht https und einen Schlüssel", () => {
  const env = (url: string, token = fakeToken) => gatewayConfig({ FAMILYOS_UNLOCK_URL: url, FAMILYOS_UNLOCK_TOKEN: token });
  assert.equal(env("https://freigabe.example.test")?.url.href, "https://freigabe.example.test/api/familyos");
  assert.ok(env("http://127.0.0.1:4010"));
  for (const bad of [env("http://freigabe.example.test"), env(""), env("freigabe"), env("https://freigabe.example.test", ""), gatewayConfig({})]) assert.equal(bad, null);
});

test("Antworten der Gegenstelle: nur klare Antworten zählen", async () => {
  const fake = await startFakeFamilyAccess();
  const saved = { ...process.env };
  const order = { key: "schluessel-1", category: "phone", device: "handy-mika", minutes: 30 };
  try {
    Object.assign(process.env, { FAMILYOS_UNLOCK_URL: fake.url, FAMILYOS_UNLOCK_TOKEN: fakeToken });
    assert.deepEqual(await getCatalog(), fakeCatalog);
    assert.equal((await sendUnlock(order)).status, "confirmed");
    assert.deepEqual(fake.state.orders, [order]);
    for (const [status, body, expected] of [[200, '{"status":"failed"}', "failed"], [409, "{}", "failed"], [200, '{"status":"unknown"}', "unknown"], [500, "{}", "unknown"], [200, "kaputt", "unknown"], [200, '{"status":"confirmed"}', "unknown"]] as const) {
      fake.state.reply = { status, body };
      assert.equal((await sendUnlock(order)).status, expected, body);
    }
    process.env.FAMILYOS_UNLOCK_TOKEN = "falscher-schluessel-falsch";
    assert.equal(await getCatalog(), null);
    await fake.stop();
    assert.equal((await sendUnlock(order)).status, "unknown");
  } finally {
    for (const key of ["FAMILYOS_UNLOCK_URL", "FAMILYOS_UNLOCK_TOKEN"]) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    await fake.stop().catch(() => undefined);
  }
});
