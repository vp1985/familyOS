import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import { db } from "../lib/db";
import { fromWallTime, wallNow } from "../lib/local-time";
import { notifyUnlock } from "../lib/push-events";
import { savePushDevice, type PushMessage } from "../lib/push";
import { carryOutUnlock, choicesFor, currentStatus, minutesUntilClosed, reserveUnlock, unlockStats, type UnlockRequest } from "../lib/screen-time";
import { devicesFor, parseCategory, parseUnlockRules, suggestedCategories } from "../lib/unlock-rules";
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
const phone: UnlockRequest = { childId: id("mika"), category: id("phone"), device: "handy-mika", minutes: 30 };
const gaming: UnlockRequest = { childId: id("mika"), category: id("ps"), device: "konsole", minutes: 30 };
const film: UnlockRequest = { childId: id("mika"), category: id("film"), device: "tv", minutes: 120 };
const lina = { ...child, childMemberId: id("lina") };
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
const all = fakeCatalog.durations;
const rule = (category: string, deviceIds: string[], minutesPerDay: number, extra: { durations?: number[]; extendDurations?: number[]; timesPerDay?: number; familyMemberId?: string } = {}) => ({ familyId: id("fam1"), familyMemberId: id("mika"), categoryId: id(category), deviceIds, minutesPerDay, durations: all, extendDurations: all, ...extra });
const change = (category: string, data: object) => db.unlockRule.updateMany({ where: { familyId: id("fam1"), categoryId: id(category) }, data });

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: [
    { id: id("mika"), familyId: id("fam1"), name: "Mika", role: "child" }, { id: id("lina"), familyId: id("fam1"), name: "Lina", role: "child" },
    { id: id("alt"), familyId: id("fam1"), name: "Alt", role: "child", archivedAt: new Date() }, { id: id("fremd"), familyId: id("fam2"), name: "Fremd", role: "child" },
  ] });
  await db.unlockCategory.createMany({ data: [
    { id: id("phone"), familyId: id("fam1"), name: "Handyzeit", services: ["phone"] }, { id: id("ps"), familyId: id("fam1"), name: "PlayStation", services: ["playstation"] },
    { id: id("film"), familyId: id("fam1"), name: "Filme", services: ["netflix", "prime-video"] }, { id: id("social"), familyId: id("fam1"), name: "Social Media", services: ["social-media"] },
    { id: id("fremde"), familyId: id("fam2"), name: "Fremd", services: ["phone"] },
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
  await db.unlockRule.createMany({ data: [rule("phone", ["handy-mika"], 60), rule("ps", ["konsole"], 60)] });
  await db.unlockDeviceLimit.deleteMany({ where: { familyId: id("fam1") } });
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  }
  await db.$disconnect();
});

test("Kinder bekommen nur erlaubte Kategorien, Geräte und Dauern", { skip }, async () => {
  assert.equal(await ask({ category: id("social"), device: "tablet-mika" }), "unlock-not-allowed");
  assert.equal(await ask({ ...gaming, device: "tv" }), "unlock-not-allowed");
  for (const bad of [{ minutes: 20 }, { minutes: NaN }, { minutes: -30 }, { device: "konsole" }, { category: id("fremde") }, { category: "phone" }, { device: "" }]) assert.equal(await ask(bad), "invalid");
  await db.unlockRule.updateMany({ where: { familyMemberId: id("mika"), categoryId: id("phone") }, data: { deviceIds: ["anderes"] } });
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
  await db.unlockRule.updateMany({ where: { familyMemberId: id("mika"), categoryId: id("phone") }, data: { minutesPerDay: 30 } });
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

test("beim ersten Mal die volle Auswahl, danach nur die Verlängerung", { skip }, async () => {
  await db.unlockRule.create({ data: rule("film", ["tv"], 240, { durations: [60, 120], extendDurations: [15, 30] }) });
  assert.equal(await ask({ ...film, minutes: 15 }), "invalid");
  await finish(await reserved(film), { status: "confirmed", endsAt: later(120) });
  assert.equal(await ask(film, later(60)), "invalid");
  const next = await reserved({ ...film, minutes: 30 }, later(60));
  assert.equal((await db.screenUnlock.findUniqueOrThrow({ where: { id: next } })).endsAt.getTime(), later(150).getTime(), "hängt sich an das laufende Ende");
  await finish(next, { status: "confirmed", endsAt: later(150) });
  assert.equal(await ask(film, later(200)), "invalid", "auch nach dem Ende nur noch die Verlängerung");
  assert.equal(await ask({ ...film, minutes: 15 }, later(200)), "ok");
  assert.equal(await ask(film, later(24 * 60)), "ok", "am nächsten Tag wieder alles");
});

test("Eltern können begrenzen, wie oft es geht", { skip }, async () => {
  await db.unlockRule.create({ data: rule("social", ["tablet-mika"], 90, { durations: [15, 30, 45], extendDurations: [] }) });
  const social = { ...film, category: id("social"), device: "tablet-mika", minutes: 45 };
  assert.equal(await ask({ ...social, minutes: 60 }), "invalid", "länger geht nie");
  await finish(await reserved(social), { status: "failed" });
  await finish(await reserved(social), { status: "confirmed", endsAt: later(45) });
  assert.equal(await ask({ ...social, minutes: 15 }, later(50)), "unlock-again");
  await change("social", { extendDurations: [15], timesPerDay: 2 });
  await finish(await reserved({ ...social, minutes: 15 }, later(50)), { status: "confirmed", endsAt: later(65) });
  assert.equal(await ask({ ...social, minutes: 15 }, later(70)), "unlock-again");
  assert.equal(await ask({ ...social, minutes: 15 }, later(70), parent), "ok", "Eltern immer");
  assert.deepEqual([0, 1, 2].map((times) => choicesFor({ durations: [30], extendDurations: [15], timesPerDay: null }, times)), [[30], [15], [15]]);
});

test("die Verlängerung zählt bis „Schluss um“ ab dem laufenden Ende", { skip }, async () => {
  await finish(await reserved(gaming, at("19:00")), { status: "confirmed", endsAt: at("19:45") });
  assert.equal(await ask(gaming, at("19:10")), "unlock-hours");
  assert.equal(await ask({ ...gaming, minutes: 15 }, at("19:10")), "ok");
});

test("ein geteiltes Gerät hat eine Obergrenze für alle Kinder zusammen", { skip }, async () => {
  await db.unlockRule.createMany({ data: [rule("film", ["tv"], 240), rule("film", ["tv"], 240, { familyMemberId: id("lina") })] });
  await db.unlockDeviceLimit.create({ data: { familyId: id("fam1"), deviceId: "tv", minutesPerDay: 180 } });
  await finish(await reserved(film, NOON, parent), { status: "confirmed", endsAt: later(120) });
  await finish(await reserved(film), { status: "confirmed", endsAt: later(240) });
  assert.equal(await ask(film, later(1), lina), "unlock-device-limit");
  // Beide fragen zugleich nach den letzten 60 Minuten.
  const both = await Promise.all([ask({ ...film, minutes: 60 }, later(1), lina), ask({ ...film, minutes: 60 }, later(1))]);
  assert.deepEqual(both.sort(), ["ok", "unlock-device-limit"]);
  assert.equal(await ask(gaming), "ok", "andere Geräte bleiben frei");
});

test("was ein anderes Kind freigeschaltet hat, wird verlängert", { skip }, async () => {
  await db.unlockRule.createMany({ data: [rule("film", ["tv"], 240), rule("film", ["tv"], 240, { familyMemberId: id("lina") })] });
  await finish(await reserved({ ...film, minutes: 60 }), { status: "confirmed", endsAt: later(60) });
  const next = await db.screenUnlock.findUniqueOrThrow({ where: { id: await reserved({ ...film, minutes: 30 }, later(10), lina) } });
  assert.deepEqual([next.familyMemberId, next.endsAt.getTime(), next.minutes], [id("lina"), later(90).getTime(), 30]);
});

test("gesendet werden die Dienste der Kategorie, nach dem Löschen nichts mehr", { skip }, async () => {
  await db.unlockRule.create({ data: rule("film", ["tv"], 240) });
  const orders: unknown[] = [];
  const gateway = async (order: { services: string[]; device: string; minutes: number }) => { orders.push([order.services, order.device, order.minutes]); return { status: "unknown" as const }; };
  await carryOutUnlock(await reserved(film), gateway);
  assert.deepEqual(orders, [[["netflix", "prime-video"], "tv", 120]]);
  const extra = await db.unlockCategory.create({ data: { familyId: id("fam1"), name: "Kurz", services: ["youtube"] } });
  const unlockId = await reserved({ ...film, category: extra.id }, NOON, parent);
  await db.unlockCategory.delete({ where: { id: extra.id } });
  await carryOutUnlock(unlockId, gateway);
  assert.equal(orders.length, 1);
  assert.equal((await db.screenUnlock.findUniqueOrThrow({ where: { id: unlockId } })).status, "failed");
});

test("Statistik: heute und 7 Tage je Kategorie, ohne Fehlschläge", () => {
  const entry = (days: number, minutes: number, category: string | null = "a", status: "confirmed" | "failed" | "unknown" = "confirmed") => ({ category, services: [`${category}`], minutes, status, startsAt: new Date(NOON.getTime() - days * 86_400_000) });
  assert.deepEqual(unlockStats([entry(0, 30), entry(0, 15, "a", "unknown"), entry(0, 60, "a", "failed"), entry(6, 10), entry(8, 500), entry(1, 90, "b"), entry(0, 5, null)], NOON),
    [{ id: "b", name: "b", today: 0, week: 90 }, { id: "a", name: "a", today: 45, week: 55 }]);
});

test("„Alle Geräte“ erlaubt die Geräte des Kindes, gemeinsame nicht", { skip }, async () => {
  await db.unlockRule.create({ data: rule("film", ["alle-mika"], 60) });
  assert.equal(await ask({ ...film, minutes: 30 }), "unlock-not-allowed", "Fernseher");
  assert.equal(await ask({ ...film, device: "tablet-mika", minutes: 30 }), "ok");
});

test("Apps gehen nur mit einem eigenen Gerät des Kindes auf", { skip }, async () => {
  const apps = ["com.instagram.android"];
  await db.unlockCategory.update({ where: { id: id("social") }, data: { apps } });
  await db.unlockRule.create({ data: rule("social", ["tablet-mika", "tv"], 240) });
  const sent = async (device: string) => {
    let order = {};
    const unlockId = await reserved({ ...film, category: id("social"), device, minutes: 15 });
    await carryOutUnlock(unlockId, async (input) => { order = input; return { status: "failed" }; });
    return (order as { apps?: string[] }).apps;
  };
  assert.equal(await sent("tablet-mika"), undefined, "ohne zugeordnetes Konto");
  await db.familyMember.update({ where: { id: id("mika") }, data: { unlockAccount: "konto-mika" } });
  assert.deepEqual(await sent("tablet-mika"), apps);
  assert.equal(await sent("tv"), undefined);
  await db.familyMember.update({ where: { id: id("mika") }, data: { unlockAccount: null } });
  await db.unlockCategory.update({ where: { id: id("social") }, data: { apps: [] } });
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

const fields = (entries: [string, string][]) => { const data = new FormData(); for (const [key, value] of entries) data.append(key, value); return data; };

test("Regeln: leer heißt nicht erlaubt, Minuten brauchen Gerät und passende Dauer", () => {
  const categories = [{ id: "h", services: ["phone"] }, { id: "f", services: ["netflix"] }];
  const parse = (entries: [string, string][], until = "19:30") => parseUnlockRules(fields([["unlockFrom", "08:00"], ["unlockUntil", until], ...entries]), categories, fakeCatalog);
  const good: [string, string][] = [["minutes|h", "45"], ["device|h", "handy-mika"], ["duration|h", "30"], ["duration|h", "15"]];
  const parsed = { categoryId: "h", deviceIds: ["handy-mika"], minutesPerDay: 45, durations: [15, 30], extendDurations: [], timesPerDay: null, baseMinutes: 0, locked: false };
  assert.deepEqual(parse([...good, ["minutes|f", ""], ["device|f", "tv"]]), { unlockFrom: "08:00", unlockUntil: "19:30", rules: [parsed] });
  assert.deepEqual(parse([...good, ["extend|h", "15"], ["times|h", "3"], ["base|h", "10"]])?.rules, [{ ...parsed, extendDurations: [15], timesPerDay: 3, baseMinutes: 10 }]);
  assert.deepEqual(parse([["minutes|f", "30"], ["device|f", "alle-mika"], ["duration|f", "30"], ["locked|f", "on"]])?.rules.map((entry) => [entry.deviceIds, entry.locked]), [[["alle-mika"], true]]);
  assert.equal(parse([["minutes|h", "30"], ["device|h", "alle-mika"], ["duration|h", "30"]]), null, "kein passendes Gerät mit dieser Kennung");
  for (const bad of [good.slice(0, 2), [good[0], good[2]], [good[0], ["device|h", "tv"], good[2]], [["minutes|h", "10"], ...good.slice(1)], [["minutes|h", "481"], ...good.slice(1)], [["minutes|h", "-5"]], [["minutes|h", "viel"]],
    [...good, ["duration|h", "20"]], [...good, ["extend|h", "x"]], [...good, ["times|h", "21"]], [...good, ["base|h", "481"]]] as [string, string][][]) assert.equal(parse(bad), null, JSON.stringify(bad));
  assert.equal(parse(good, "07:00"), null);
});

test("Kategorien: Name und bekannte Dienste, Handyzeit bleibt für sich", () => {
  const parse = (name: string, ...services: string[]) => parseCategory(fields([["name", name], ...services.map((service): [string, string] => ["service", service])]), fakeCatalog);
  assert.deepEqual(parse(" Filme ", "netflix", "prime-video", "netflix"), { name: "Filme", services: ["netflix", "prime-video"], apps: [] });
  for (const bad of [parse("", "netflix"), parse("x"), parse("x", "phone", "netflix"), parse("x", "unbekannt"), parse("x", "netflix", "unbekannt"), parse("x".repeat(41), "netflix")]) assert.equal(bad, null);
  assert.deepEqual(devicesFor({ services: ["phone"] }, fakeCatalog).map((device) => device.id), ["handy-mika"]);
  assert.deepEqual([devicesFor({ services: [] }, fakeCatalog), devicesFor({ services: ["netflix", "weg"] }, fakeCatalog)], [[], []]);
  assert.deepEqual(suggestedCategories(fakeCatalog).map((category) => category.name), ["Handyzeit", "Social Media", "YouTube", "Filme und Serien", "PlayStation"]);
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
  const order = { key: "schluessel-1", services: ["phone"], device: "handy-mika", minutes: 30 };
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
