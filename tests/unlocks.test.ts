import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { hashSessionToken } from "../lib/auth-utils";
import { db } from "../lib/db";
import { savePushDevice, type PushMessage, type PushSender } from "../lib/push";
import { notifyTaskReturned, notifyUnlock } from "../lib/push-events";
import { parseTaskTemplateInput, updateTaskSeriesWithTransaction } from "../lib/tasks";
import { findUnlockBridge, getTodayUnlocks, getUnlockTasks, parseBridgeRequest, parseUnlockUrl, recordUnlock, reportTasksDone, reportedTasksToday } from "../lib/unlocks";

const skip = Boolean(process.env.DATABASE_URL) || existsSync(".env") ? false : "DATABASE_URL oder .env nötig";
const prefix = `unlock-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const access = { familyId: id("fam1"), userId: id("alex") };
const day = (offset: number, time = "00:00") => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  return new Date(Date.parse(`${today}T${time}:00.000Z`) + offset * 86_400_000);
};
const people = { alex: "owner", bo: "admin", olga: "viewer", mika: "child", lina: "child" } as const;
const statusOf = async (name: string) => (await db.taskOccurrence.findUniqueOrThrow({ where: { id: id(name) } })).status;
const titles = async (child = "p-mika", family = "fam1") => (await getUnlockTasks(id(family), id(child)))?.map((task) => task.title);
const unlock = (extra: object = {}) => ({ type: "unlock", child: id("p-mika"), key: id("key-1"), services: ["YouTube"], devices: ["Konsole"], startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 45 * 60_000).toISOString(), tasksChecked: true, ...extra });
const record = (extra: object = {}) => {
  const input = parseBridgeRequest(unlock(extra));
  assert.ok(input?.type === "unlock");
  return recordUnlock(id("fam1"), input);
};

async function received(event: (send: PushSender) => Promise<unknown>) {
  const got: Record<string, PushMessage> = {};
  await event(async (device, payload) => { got[device.endpoint.split(`${prefix}-`)[1]] = JSON.parse(payload); });
  return got;
}

before(async () => {
  if (skip) return;
  await db.family.createMany({ data: [{ id: id("fam1"), name: "A" }, { id: id("fam2"), name: "B" }] });
  await db.familyMember.createMany({ data: [
    ...["mika", "lina"].map((name) => ({ id: id(`p-${name}`), familyId: id("fam1"), name, role: "child" as const })),
    { id: id("p-alex"), familyId: id("fam1"), name: "alex", role: "parent" as const },
    { id: id("p-alt"), familyId: id("fam1"), name: "alt", role: "child" as const, archivedAt: new Date() },
    { id: id("p-fremd"), familyId: id("fam2"), name: "fremd", role: "child" as const },
  ] });
  for (const [name, role] of Object.entries(people)) {
    await db.user.create({ data: {
      id: id(name), name, email: `${id(name)}@example.test`, passwordHash: "x",
      familyUsers: { create: { familyId: id("fam1"), role, familyMemberId: role === "child" ? id(`p-${name}`) : null } },
      sessions: { create: { id: id(`s-${name}`), tokenHash: id(name), expiresAt: new Date(Date.now() + 600_000) } },
    } });
    await savePushDevice(id(`s-${name}`), { endpoint: `https://fcm.googleapis.com/fcm/send/${id(name)}`, p256dh: "x", auth: "x" });
  }
  const template = (name: string, requiredForUnlock: boolean, family = "fam1") => db.taskTemplate.create({ data: { id: id(name), familyId: id(family), title: name, category: "x", createdByUserId: id("alex"), requiredForUnlock } });
  await template("pflicht", true);
  await template("frei", false);
  await template("pflicht-fremd", true, "fam2");
  const task = (name: string, extra: object = {}) => db.taskOccurrence.create({ data: { id: id(name), familyId: id("fam1"), taskTemplateId: id("pflicht"), familyMemberId: id("p-mika"), titleSnapshot: name, dueAt: day(0), ...extra } });
  await task("zimmer", { moneyRewardCents: 500, subtasks: { create: { titleSnapshot: "Boden" } } });
  await task("spaeter", { dueAt: day(0, "20:00") });
  await task("gestern", { dueAt: day(-1) });
  await task("morgen", { dueAt: day(1) });
  await task("freiwillig", { taskTemplateId: id("frei") });
  await task("von-lina", { familyMemberId: id("p-lina") });
  await task("fremd", { familyId: id("fam2"), taskTemplateId: id("pflicht-fremd"), familyMemberId: id("p-fremd") });
  await db.unlockBridge.create({ data: { familyId: id("fam1"), tokenHash: hashSessionToken(id("token")), createdByUserId: id("alex") } });
});

after(async () => {
  if (!skip) {
    await db.family.deleteMany({ where: { id: { startsWith: prefix } } });
    await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  }
  await db.$disconnect();
});

test("der Schlüssel gilt nur exakt und solange der Elternteil Zugang hat", { skip }, async () => {
  for (const header of [null, "", id("token"), `Bearer ${id("falsch")}`, `Basic ${id("token")}`]) assert.equal(await findUnlockBridge(header), null);
  assert.deepEqual(await findUnlockBridge(`Bearer ${id("token")}`), access);
  const link = { userId: id("alex") };
  await db.familyUser.updateMany({ where: link, data: { role: "viewer" } });
  assert.equal(await findUnlockBridge(`Bearer ${id("token")}`), null);
  await db.familyUser.updateMany({ where: link, data: { role: "owner" } });
});

test("gefragt wird nur nach eigenen Pflichtaufgaben bis heute Abend", { skip }, async () => {
  const tasks = await getUnlockTasks(id("fam1"), id("p-mika"));
  assert.deepEqual(tasks?.map((task) => task.title), ["gestern", "zimmer", "spaeter"]);
  assert.deepEqual(tasks?.[1].steps, ["Boden"]);
  assert.match(tasks?.[0].overdue ?? "", /^seit /);
  assert.equal(tasks?.[1].overdue, null);
  assert.doesNotMatch(JSON.stringify(tasks), /cents|reward|500/i);
  for (const other of ["p-fremd", "p-alt", "p-alex", "gibt-es-nicht"]) assert.equal(await titles(other), undefined);
});

test("Melden hakt nur verlangte Aufgaben dieses Kindes ab und bestätigt nichts", { skip }, async () => {
  await reportTasksDone(access, id("p-mika"), ["zimmer", "freiwillig", "von-lina", "fremd"].map(id));
  assert.deepEqual(await Promise.all(["zimmer", "freiwillig", "von-lina", "fremd"].map(statusOf)), ["done", "open", "open", "open"]);
  assert.equal(await db.moneyTransaction.count({ where: { familyId: id("fam1") } }), 0);
  assert.deepEqual(await titles(), ["gestern", "spaeter"]);
  await reportTasksDone(access, id("p-mika"), [id("gestern"), id("spaeter")]);
  assert.deepEqual(await titles(), []);
});

test("jede Freischaltung wird einmal vermerkt und einmal an die Eltern gemeldet", { skip }, async () => {
  const first = await record();
  assert.equal(first?.isNew, true);
  assert.deepEqual(await record({ services: ["Gaming"] }), { id: first?.id, isNew: false });
  assert.equal(await record({ key: id("key-2"), child: id("p-fremd") }), null);
  assert.equal(await record({ key: id("key-3"), startsAt: day(-4).toISOString(), endsAt: new Date(day(-4).getTime() + 60_000).toISOString() }), null, "zu alt");
  assert.equal(await record({ key: id("key-4"), startsAt: new Date(Date.now() + 3_600_000).toISOString(), endsAt: new Date(Date.now() + 7_200_000).toISOString() }), null, "Zukunft");

  const got = await received((send) => notifyUnlock(id("fam1"), first!.id, send));
  assert.deepEqual(Object.keys(got).sort(), ["alex", "bo"]);
  assert.equal(got.alex.title, "mika: YouTube");
  assert.match(got.alex.body, /^\d\d:\d\d bis \d\d:\d\d Uhr\. Als erledigt gemeldet: .*zimmer/);
  assert.doesNotMatch(got.alex.body, /freiwillig|von-lina/);
  assert.deepEqual(await received((send) => notifyUnlock(id("fam2"), first!.id, send)), {}, "fremde Familie");

  const unchecked = await record({ key: id("key-5"), child: id("p-lina"), tasksChecked: false });
  assert.match((await received((send) => notifyUnlock(id("fam1"), unchecked!.id, send))).bo.body, /Aufgaben nicht geprüft$/);
  await db.user.update({ where: { id: id("bo") }, data: { mutedPushKinds: ["unlocks"] } });
  assert.deepEqual(Object.keys(await received((send) => notifyUnlock(id("fam1"), first!.id, send))), ["alex"]);
});

test("Startseite zeigt Freischaltung und Stand, „Stimmt nicht“ sperrt wieder", { skip }, async () => {
  const mika = (await getTodayUnlocks(id("fam1"))).find((child) => child.name === "mika");
  assert.equal(mika?.unlocks.length, 1);
  assert.deepEqual(mika?.tasks.map((task) => [task.title, task.status]).sort(), [["gestern", "done"], ["spaeter", "done"], ["zimmer", "done"]]);
  assert.deepEqual(await getTodayUnlocks(id("fam2")), []);

  await db.taskOccurrence.update({ where: { id: id("zimmer") }, data: { status: "open", doneAt: null } });
  assert.deepEqual(await titles(), ["zimmer"]);
  assert.deepEqual((await reportedTasksToday(id("fam1"), id("p-mika"))).map((task) => task.titleSnapshot).sort(), ["gestern", "spaeter"]);
  const got = await received((send) => notifyTaskReturned({ familyId: id("fam1"), userId: id("alex"), role: "owner" }, id("zimmer"), send));
  assert.deepEqual(Object.keys(got), ["mika"]);
  assert.equal(got.mika.title, "Aufgabe ist wieder offen");
});

test("Pflichtaufgaben brauchen immer die Bestätigung der Eltern", { skip }, async () => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ title: "Müll", category: "Haushalt", startsAt: day(0).toISOString().slice(0, 10), familyMemberId: id("p-lina"), approvalMode: "auto" })) form.set(name, value);
  const optional = parseTaskTemplateInput(form);
  assert.ok(!("success" in optional));
  assert.deepEqual([optional.requiredForUnlock, optional.requiresConfirmation], [false, false]);
  form.set("requiredForUnlock", "on");
  const required = parseTaskTemplateInput(form);
  assert.ok(!("success" in required));
  assert.deepEqual([required.requiredForUnlock, required.requiresConfirmation], [true, true]);

  // Auch schon angelegte Termine folgen dem Häkchen.
  await db.taskTemplate.create({ data: { id: id("muell"), familyId: id("fam1"), title: "Müll", category: "x", createdByUserId: id("alex"), startsAt: day(0), assignments: { create: { familyMemberId: id("p-lina") } } } });
  await db.taskOccurrence.create({ data: { id: id("muell-1"), familyId: id("fam1"), taskTemplateId: id("muell"), familyMemberId: id("p-lina"), titleSnapshot: "Müll", dueAt: day(0), requiresConfirmation: false } });
  assert.ok(!(await titles("p-lina"))?.includes("Müll"));
  assert.ok(await db.$transaction((tx) => updateTaskSeriesWithTransaction(tx, id("fam1"), id("muell"), required)));
  assert.ok((await titles("p-lina"))?.includes("Müll"));
  await reportTasksDone(access, id("p-lina"), [id("muell-1")]);
  assert.equal(await statusOf("muell-1"), "done");
});

test("nur bekannte Anfragen werden angenommen", () => {
  assert.ok(parseBridgeRequest(unlock()));
  assert.ok(parseBridgeRequest({ type: "done", child: "a", tasks: ["b"] }));
  for (const bad of [null, {}, { type: "confirm", child: "a", tasks: ["b"] }, { type: "done", child: "a", tasks: [] }, { type: "done", child: "a", tasks: [{ not: "" }] },
    unlock({ services: [] }), unlock({ key: "" }), unlock({ endsAt: new Date(0).toISOString() }), unlock({ startsAt: "gestern" }), unlock({ tasksChecked: "ja" })]) assert.equal(parseBridgeRequest(bad), null);
});

test("Knopf „Freigeben“ nimmt nur https-Adressen ohne Zugangsdaten", () => {
  assert.equal(parseUnlockUrl(" https://freigabe.example.test "), "https://freigabe.example.test/");
  assert.equal(parseUnlockUrl("  "), null);
  for (const bad of ["http://freigabe.example.test", "javascript:alert(1)", "freigabe.example.test", "https://a:b@example.test", `https://example.test/${"x".repeat(300)}`]) {
    assert.equal(parseUnlockUrl(bad), undefined, bad);
  }
});
