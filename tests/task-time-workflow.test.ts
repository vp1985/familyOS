import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import test, { after, before } from "node:test";
import { db } from "../lib/db";
import { listReferenceRuns, saveReferenceRun, startReferenceRun } from "../lib/task-reference-runs";
import { applyExpectedDuration, getTemplateTimeStatistics } from "../lib/task-time-statistics";
import { addManualTaskTime, applyTimerAction, closeOverdueTimers, correctTaskTime, reviewTaskTime, startTaskTime, TaskTimeError, type FamilyActor } from "../lib/task-time-store";
import { getTimeMarkImportData, importTimeMarkSessions } from "../lib/timemark-import";
import { decidePayout, getWorkAccountData, requestPayout } from "../lib/work-account";

const hasDatabase = Boolean(process.env.DATABASE_URL) || existsSync(".env");
const skip = hasDatabase ? false : "DATABASE_URL oder .env nötig";
const prefix = `zeit-${randomUUID()}`;
const id = (name: string) => `${prefix}-${name}`;
const at = (time: string) => new Date(`2026-03-10T${time}:00.000Z`);
const error = (code: string) => (thrown: unknown) => thrown instanceof TaskTimeError && thrown.code === code;

const parent: FamilyActor = { familyId: id("fam"), userId: id("user"), role: "owner", childMemberId: null };
const mia: FamilyActor = { ...parent, role: "child", childMemberId: id("mia") };
const stranger: FamilyActor = { ...parent, familyId: id("fremd") };
const viewer: FamilyActor = { ...parent, role: "viewer" };

async function createTask(name: string, member: string, pay: object = {}) {
  const template = await db.taskTemplate.create({ data: { familyId: parent.familyId, title: name, category: "test", createdByUserId: parent.userId } });
  const occurrence = await db.taskOccurrence.create({ data: { familyId: parent.familyId, taskTemplateId: template.id, familyMemberId: id(member), titleSnapshot: name, ...pay } });
  return { id: occurrence.id, templateId: template.id };
}
const balance = async (child: string) => (await db.workAccountEntry.aggregate({ where: { childId: id(child) }, _sum: { amountCents: true } }))._sum.amountCents ?? 0;
const hourly = { payMode: "HOURLY_RATE" as const, hourlyRateCents: 600 };

before(async () => {
  if (skip) return;
  await db.user.create({ data: { id: parent.userId, email: `${prefix}@example.test`, name: "Test", passwordHash: "x" } });
  await db.family.createMany({ data: [{ id: parent.familyId, name: "A" }, { id: stranger.familyId, name: "B" }] });
  await db.familyMember.createMany({ data: ["mia", "noah", "papa", "zoe"].map((name) => ({ id: id(name), familyId: parent.familyId, name, role: name === "papa" ? "parent" as const : "child" as const })) });
});

after(async () => {
  if (skip) return;
  const where = { familyId: parent.familyId };
  await db.$transaction(async (tx) => {
    // Das Ereignisprotokoll lässt sich sonst nicht löschen.
    await tx.$executeRawUnsafe('ALTER TABLE "TaskTimeEvent" DISABLE TRIGGER "TaskTimeEvent_append_only_guard"');
    await tx.workAccountEntry.deleteMany({ where });
    await tx.workPayoutRequest.deleteMany({ where });
    await tx.taskTimeEntry.deleteMany({ where });
    await tx.$executeRawUnsafe('ALTER TABLE "TaskTimeEvent" ENABLE TRIGGER "TaskTimeEvent_append_only_guard"');
    await tx.timeMarkImportReceipt.deleteMany({ where });
    await tx.family.deleteMany({ where: { id: { in: [parent.familyId, stranger.familyId] } } });
    await tx.user.delete({ where: { id: parent.userId } });
  });
  await db.$disconnect();
});

test("Stundenlohn: messen, freigeben, einmal buchen und als Differenz korrigieren", { skip }, async () => {
  const task = await createTask("Rasen", "mia", hourly);
  const entry = await startTaskTime(mia, task.id, at("10:00"));
  await assert.rejects(startTaskTime(mia, task.id, at("10:01")), error("time-already-running"));
  await applyTimerAction(mia, entry, "PAUSE", undefined, at("10:20"));
  await assert.rejects(applyTimerAction(mia, entry, "PAUSE", undefined, at("10:21")), error("time-state"));
  await applyTimerAction(mia, entry, "RESUME", undefined, at("10:30"));
  await applyTimerAction(mia, entry, "COMPLETE", undefined, at("10:40"));
  assert.equal(await balance("mia"), 0);
  assert.equal((await db.taskOccurrence.findUniqueOrThrow({ where: { id: task.id } })).status, "in_progress");

  await assert.rejects(reviewTaskTime(mia, entry, "APPROVED"), error("time-forbidden"));
  await assert.rejects(reviewTaskTime(stranger, entry, "APPROVED"), error("time-not-found"));
  const results = await Promise.allSettled([1, 2, 3].map(() => reviewTaskTime(parent, entry, "APPROVED")));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(await balance("mia"), 300);

  await assert.rejects(correctTaskTime(mia, entry, { minutes: "90", reason: "mehr Geld" }), error("time-forbidden"));
  await assert.rejects(correctTaskTime(parent, entry, { minutes: "20", reason: "" }), error("time-reason"));
  await correctTaskTime(parent, entry, { minutes: "20", reason: "Pause vergessen" });
  await correctTaskTime(parent, entry, { minutes: "25", reason: "doch länger" });
  assert.equal(await balance("mia"), 250);
  const bookings = await db.workAccountEntry.findMany({ where: { taskTimeEntryId: entry }, orderBy: { createdAt: "asc" } });
  assert.deepEqual(bookings.map((booking) => [booking.source, booking.amountCents, booking.balanceAfterCents]), [["TASK_TIME", 300, 300], ["ADJUSTMENT", -100, 200], ["ADJUSTMENT", 50, 250]]);
  assert.equal(bookings[2].reversedEntryId, bookings[1].id);
  await assert.rejects(db.workAccountEntry.update({ where: { id: bookings[0].id }, data: { amountCents: 1 } }));
});

test("Festbetrag gilt pro Aufgabe, auch bei mehreren Etappen", { skip }, async () => {
  const task = await createTask("Keller", "noah", { payMode: "FIXED_AMOUNT", fixedAmountCents: 500 });
  const entries = await Promise.all(["2026-03-10T10:00", "2026-03-11T10:00"].map((startedAt) => addManualTaskTime(parent, task.id, { startedAt, minutes: "30" })));
  await Promise.all(entries.map((entry) => reviewTaskTime(parent, entry, "APPROVED")));
  assert.equal(await balance("noah"), 500);
});

test("Rechte: Geschwister, Betreuung und fremde Familien messen nichts", { skip }, async () => {
  const task = await createTask("Müll", "noah", hourly);
  await assert.rejects(startTaskTime(mia, task.id), error("invalid-task"));
  await assert.rejects(startTaskTime(viewer, task.id), error("time-forbidden"));
  await assert.rejects(startTaskTime(stranger, task.id), error("invalid-task"));
  await assert.rejects(addManualTaskTime(mia, task.id, { startedAt: "2026-03-10T10:00", minutes: "30" }), error("invalid-task"));
});

test("Erwachsene werden nie bezahlt; unbezahlte Zeit braucht nur auf Wunsch eine Freigabe", { skip }, async () => {
  const adult = await addManualTaskTime(parent, (await createTask("Auto", "papa", hourly)).id, { startedAt: "2026-03-10T10:00", minutes: "60" });
  assert.deepEqual(await db.taskTimeEntry.findUniqueOrThrow({ where: { id: adult }, select: { payMode: true, reviewStatus: true } }), { payMode: "NONE", reviewStatus: "NOT_REQUIRED" });
  const checked = await addManualTaskTime(mia, (await createTask("Lesen", "mia", { unpaidTimeRequiresApproval: true })).id, { startedAt: "2026-03-10T10:00", minutes: "15" });
  const before = await balance("mia");
  await reviewTaskTime(parent, checked, "APPROVED");
  assert.equal(await balance("mia"), before);
  await assert.rejects(addManualTaskTime(mia, (await createTask("Zukunft", "mia")).id, { startedAt: "2099-01-01T10:00", minutes: "5" }), error("time-invalid"));
});

test("zurückgegebene Zeit korrigiert das Kind und sie wird neu geprüft", { skip }, async () => {
  const entry = await addManualTaskTime(mia, (await createTask("Fenster", "mia", hourly)).id, { startedAt: "2026-03-10T12:00", minutes: "120" });
  await reviewTaskTime(parent, entry, "RETURNED", "zu viel");
  await correctTaskTime(mia, entry, { minutes: "60", reason: "verschätzt" });
  assert.equal((await db.taskTimeEntry.findUniqueOrThrow({ where: { id: entry } })).reviewStatus, "PENDING");
  const before = await balance("mia");
  await reviewTaskTime(parent, entry, "REJECTED", "nicht gemacht");
  assert.equal(await balance("mia"), before);
});

test("vergessene Zeiten enden um Mitternacht Ortszeit, auch in der Pause und beim zweiten Lauf", { skip }, async () => {
  const running = await startTaskTime(parent, (await createTask("Nacht", "zoe", hourly)).id, new Date("2026-03-28T21:00:00.000Z"));
  await applyTimerAction(parent, running, "PAUSE", undefined, new Date("2026-03-28T22:00:00.000Z"));
  assert.equal(await closeOverdueTimers(parent.familyId, new Date("2026-03-28T22:59:00.000Z")), 0);
  assert.equal(await closeOverdueTimers(parent.familyId, new Date("2026-03-29T08:00:00.000Z")), 1);
  assert.equal(await closeOverdueTimers(parent.familyId, new Date("2026-03-29T08:00:00.000Z")), 0);
  const entry = await db.taskTimeEntry.findUniqueOrThrow({ where: { id: running }, include: { events: true } });
  assert.equal(entry.endedAt?.toISOString(), "2026-03-28T23:00:00.000Z");
  assert.equal(entry.accumulatedPauseSeconds, 3600);
  assert.equal(entry.reviewStatus, "PENDING");
  assert.ok(entry.events.some((event) => event.type === "MIDNIGHT_STOP"));
});

test("Auszahlungen reservieren Guthaben und buchen erst beim Auszahlen", { skip }, async () => {
  const entry = await addManualTaskTime(parent, (await createTask("Garten", "zoe", hourly)).id, { startedAt: "2026-03-10T08:00", minutes: "250" });
  await reviewTaskTime(parent, entry, "APPROVED");
  const zoe = { ...mia, childMemberId: id("zoe") };
  assert.equal(await balance("zoe"), 2500);
  await assert.rejects(requestPayout(zoe, { amount: "15", method: "CASH" }), error("payout-cash-step"));
  await assert.rejects(requestPayout(viewer, { childId: id("zoe"), amount: "10", method: "CASH" }), error("time-forbidden"));
  const requests = await Promise.allSettled([1, 2, 3].map(() => requestPayout(zoe, { childId: id("mia"), amount: "20", method: "CASH" })));
  const created = requests.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  assert.equal(created.length, 1);
  const own = await getWorkAccountData(zoe);
  assert.deepEqual(own.accounts.map((account) => [account.child.id, account.availableCents, account.reservedCents]), [[id("zoe"), 500, 2000]]);

  await assert.rejects(decidePayout(zoe, created[0], "PAY"), error("time-forbidden"));
  await assert.rejects(decidePayout(mia, created[0], "CANCEL"), error("payout-state"));
  await assert.rejects(decidePayout(stranger, created[0], "PAY"), error("payout-state"));
  await decidePayout(parent, created[0], "APPROVE");
  await Promise.allSettled([1, 2].map(() => decidePayout(parent, created[0], "PAY")));
  assert.equal(await balance("zoe"), 500);
  // Eine spätere Korrektur darf den Saldo ins Minus bringen.
  await correctTaskTime(parent, entry, { minutes: "100", reason: "Uhr falsch" });
  assert.equal(await balance("zoe"), -1000);
});

test("Statistik trennt Kinder und Probeläufe und ändert nichts von selbst", { skip }, async () => {
  const task = await createTask("Tisch", "mia");
  await addManualTaskTime(mia, task.id, { startedAt: "2026-03-10T10:00", minutes: "12" });
  await addManualTaskTime(mia, task.id, { startedAt: "2026-03-10T11:00", minutes: "10" });
  await startReferenceRun(parent, "Tisch", at("10:00"));
  const [run] = await listReferenceRuns(parent);
  await saveReferenceRun(parent, run.id, { steps: ["abräumen", " ", "wischen"], stop: true }, at("10:07"));
  await db.taskReferenceRun.update({ where: { id: run.id }, data: { taskTemplateId: task.templateId } });
  await assert.rejects(startReferenceRun(mia, "Tisch"), error("time-forbidden"));

  const statistics = await getTemplateTimeStatistics(parent.familyId, task.templateId);
  assert.deepEqual(statistics.children.map((child) => [child.count, child.medianMinutes, child.suggestedMinutes]), [[1, 22, 25]]);
  assert.equal(statistics.reference?.medianMinutes, 7);
  assert.deepEqual((await listReferenceRuns(parent))[0].steps, ["abräumen", "wischen"]);
  assert.equal((await db.taskTemplate.findUniqueOrThrow({ where: { id: task.templateId } })).expectedChildDurationMinutes, null);
  await applyExpectedDuration(parent, task.templateId, 25);
  assert.equal((await db.taskTemplate.findUniqueOrThrow({ where: { id: task.templateId } })).expectedChildDurationMinutes, 25);
  await assert.rejects(applyExpectedDuration(stranger, task.templateId, 5), error("invalid-task"));
});

test("TimeMark-Import: nur Eltern, pro Familie nur einmal, ohne Freigabe und Gutschrift", { skip }, async () => {
  const task = await createTask("Üben", "noah", hourly);
  const session = (name: string) => ({ id: id(name), name, state: { kind: "STOPWATCH", status: "COMPLETED", elapsedMs: 1_800_000 }, createdAt: "2026-03-10T10:00:00.000Z", updatedAt: "2026-03-10T11:00:00.000Z", amountCents: 99999 });
  const item = (name: string, taskOccurrenceId = task.id) => ({ taskOccurrenceId, session: session(name) });
  for (const actor of [mia, viewer]) {
    await assert.rejects(importTimeMarkSessions(actor, [item("s1")]), error("time-forbidden"));
    await assert.rejects(getTimeMarkImportData(actor), error("time-forbidden"));
  }
  await assert.rejects(importTimeMarkSessions(stranger, [item("s1")]), error("invalid-task"));
  await assert.rejects(importTimeMarkSessions(parent, []), error("timemark-empty"));
  await assert.rejects(importTimeMarkSessions(parent, [item("s1"), { taskOccurrenceId: task.id, session: {} }]), error("timemark-invalid"));

  // Alles oder nichts: Eine falsche Aufgabe nimmt auch die gültige Sitzung zurück.
  await assert.rejects(importTimeMarkSessions(parent, [item("s1"), item("s2", "gibt-es-nicht")]), error("invalid-task"));
  assert.deepEqual((await getTimeMarkImportData(parent)).importedIds, []);

  const before = await balance("noah");
  const other = await createTask("Andere Person", "mia");
  const results = await Promise.allSettled([importTimeMarkSessions(parent, [item("s1"), item("s2")]), importTimeMarkSessions(parent, [item("s2", other.id), item("s1", other.id)])]);
  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(await importTimeMarkSessions(parent, [item("s1"), item("s3")]), 1);
  await assert.rejects(importTimeMarkSessions(parent, [item("s3")]), error("timemark-duplicate"));

  const entries = await db.taskTimeEntry.findMany({ where: { familyId: parent.familyId, source: "TIME_MARK_IMPORT" }, include: { events: true } });
  assert.equal(entries.length, 3);
  const third = entries.find((entry) => entry.importReference === id("s3"));
  assert.deepEqual([third?.childId, third?.reviewStatus, third?.correctedWorkedSeconds, third?.events[0].type], [id("noah"), "PENDING", 1800, "IMPORTED"]);
  assert.equal(await balance("noah"), before);
  await reviewTaskTime(parent, third!.id, "APPROVED");
  assert.equal(await balance("noah"), before + 300);
});
