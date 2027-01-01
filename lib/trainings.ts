import type { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFamilyAdmin, requireFamilyAdminOrChild } from "@/lib/family-context";
import { addWallDays, fromWallTime, startOfWallDay, toWallTime, wallNow } from "@/lib/local-time";
import { mondayOf } from "@/lib/calendar-view";
import { notifyTask } from "@/lib/push-events";
import { groupTrainingDays, selectTrainingMonth } from "@/lib/training-calendar";
import { completeOpenTask, refreshTaskSeries } from "@/lib/tasks";

/**
 * Trainings aus VeraVital, die Schnittstelle beschreibt docs/veravital.md. Gespeichert wird nur, wer wann wie lange
 * trainiert hat. Übungen und Sätze holt der Trainingskalender bei jedem Öffnen frisch und speichert sie nicht. Die Adresse steht auf dem Server, weil sonst jede Familie fremde Geräte im Heimnetz abfragen könnte.
 */
const id = z.string().min(1).max(64);
/** Ein leerer oder überlanger Name soll nicht den ganzen Abgleich verhindern. */
const name = z.string().transform((text) => text.trim().slice(0, 200) || "Ohne Namen");
const personSchema = z.object({ id, name });
const answerSchema = z.object({
  version: z.literal(1),
  members: z.array(personSchema).max(100),
  workouts: z.array(z.object({ id, memberId: id, name, endedAt: z.iso.datetime(), durationSec: z.number().min(0).max(7 * 86_400) })).max(5000),
});
type Answer = z.infer<typeof answerSchema>;
type SyncError = "key" | "offline" | "format";

const isSyncError = (value: unknown): value is SyncError => value === "key" || value === "offline" || value === "format";

const amount = z.number().min(0).max(1_000_000).nullable();
const calendarSchema = z.object({
  version: z.literal(2),
  workouts: z.array(z.object({
    id, memberId: id, name, startedAt: z.iso.datetime(), durationSec: z.number().min(0),
    exercises: z.array(z.object({ name, sets: z.array(z.object({ reps: amount, weightKg: amount, durationSec: amount })).max(1000) })).max(200),
  })).max(20_000),
  entries: z.array(z.object({ id, memberId: id, name, at: z.iso.datetime(), sets: amount, reps: amount, durationSec: amount })).max(20_000),
});

const DAYS_BACK = 14;
/** Wer nur kurz auf „Fertig“ tippt, hat noch keine Aufgabe erledigt. */
export const MIN_TASK_MINUTES = 10;

export function trainingUrl(env: Partial<Record<string, string>> = process.env) {
  const url = URL.parse(env.VERAVITAL_URL ?? "");
  const local = url?.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  return url && (url.protocol === "https:" || local) ? new URL("/api/familyos/workouts", url) : null;
}

async function fetchAnswer(url: URL, token: string, since: Date, version?: 2): Promise<unknown> {
  const target = new URL(url);
  if (version) target.searchParams.set("version", String(version));
  target.searchParams.set("since", since.toISOString());
  let response: Response;
  try {
    response = await fetch(target, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${token}` } });
    if (response.status === 401) return "key";
    if (!response.ok) return "offline";
  } catch {
    return "offline";
  }
  return response.json().catch(() => null);
}

async function fetchTrainings(url: URL, token: string, since: Date): Promise<Answer | SyncError> {
  const answer = await fetchAnswer(url, token, since);
  return isSyncError(answer) ? answer : answerSchema.safeParse(answer).data ?? "format";
}

/** Gleicht eine Familie ab. Fehlt ein Training im abgeholten Zeitraum, wurde es in VeraVital gelöscht. */
export async function syncFamilyTrainings(familyId: string, now = new Date()): Promise<SyncError | null> {
  const url = trainingUrl();
  const link = await db.trainingLink.findUnique({ where: { familyId } });
  if (!url || !link) return "offline";
  const since = new Date(now.getTime() - DAYS_BACK * 86_400_000);
  const answer = await fetchTrainings(url, link.token, since);
  if (typeof answer === "string") {
    await db.trainingLink.updateMany({ where: { familyId, token: link.token }, data: { lastError: answer } });
    return answer;
  }

  const members = await db.familyMember.findMany({ where: { familyId, archivedAt: null, trainingPersonId: { not: null } }, select: { id: true, trainingPersonId: true } });
  const memberOf = new Map(members.map((member) => [member.trainingPersonId, member.id]));
  const trainings = answer.workouts.flatMap((workout) => {
    const familyMemberId = memberOf.get(workout.memberId);
    return familyMemberId && new Date(workout.endedAt) >= since
      ? [{ externalId: workout.id, familyMemberId, name: workout.name, endedAt: new Date(workout.endedAt), minutes: Math.round(workout.durationSec / 60) }]
      : [];
  });
  await db.$transaction(async (tx) => {
    // Wurde inzwischen getrennt oder neu verbunden, gilt diese Antwort nicht mehr.
    const { count } = await tx.trainingLink.updateMany({ where: { familyId, token: link.token }, data: { people: answer.members, lastSyncedAt: now, lastError: null } });
    if (count === 0) return;
    await tx.training.deleteMany({ where: { familyId, endedAt: { gte: since }, externalId: { notIn: trainings.map((training) => training.externalId) } } });
    for (const { externalId, ...data } of trainings) {
      await tx.training.upsert({ where: { familyId_externalId: { familyId, externalId } }, create: { familyId, externalId, ...data }, update: data });
    }
  }, { timeout: 30_000 });
  await completeTrainingTasks(familyId, now);
  return null;
}

/**
 * Jedes Training erledigt höchstens eine Aufgabe, und zwar vom selben Tag. Lehnen Eltern sie ab, bleibt sie offen.
 * Was vor gestern war, zählt nicht mehr: Beim Verbinden kommen die letzten zwei Wochen auf einmal.
 */
async function completeTrainingTasks(familyId: string, now: Date) {
  const yesterday = fromWallTime(addWallDays(startOfWallDay(toWallTime(now)), -1));
  const waiting = await db.training.findMany({ where: { familyId, handledAt: null }, orderBy: { endedAt: "asc" } });
  if (waiting.length === 0) return;
  await refreshTaskSeries(familyId);
  for (const training of waiting) {
    // Erst vermerken: App und Hintergrunddienst können gleichzeitig abgleichen.
    const { count } = await db.training.updateMany({ where: { id: training.id, handledAt: null }, data: { handledAt: new Date() } });
    if (count === 0 || training.minutes < MIN_TASK_MINUTES || training.endedAt < yesterday) continue;
    try {
      const day = startOfWallDay(toWallTime(training.endedAt));
      const task = await db.taskOccurrence.findFirst({
        where: {
          familyId, familyMemberId: training.familyMemberId, planningEventId: null, taskTemplate: { doneByTraining: true },
          status: { in: ["open", "in_progress"] }, dueAt: { gte: day, lt: addWallDays(day, 1) },
        },
        orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
        select: { id: true, taskTemplate: { select: { createdByUserId: true } } },
      });
      // Mit den engen Rechten der Betreuung: Bestätigungen und Geld bleiben bei den Eltern.
      if (!task || !await completeOpenTask({ familyId, userId: task.taskTemplate.createdByUserId, role: "viewer" }, task.id)) continue;
      await notifyTask({ familyId, userId: "", role: "viewer" }, task.id).catch((error) => console.error("Benachrichtigung fehlgeschlagen:", (error as Error).message));
    } catch (error) {
      await db.training.updateMany({ where: { id: training.id }, data: { handledAt: null } });
      throw error;
    }
  }
}

/** Läuft alle fünf Minuten über `npm run trainings:sync`. Meldet, wie viele Familien nicht abgeglichen wurden. */
export async function syncAllTrainings(now = new Date(), scope: Prisma.TrainingLinkWhereInput = {}) {
  if (!trainingUrl()) return 0;
  let failed = 0;
  for (const { familyId } of await db.trainingLink.findMany({ where: scope, select: { familyId: true } })) {
    const error = await syncFamilyTrainings(familyId, now).catch((reason) => (reason as Error).message);
    if (!error) continue;
    failed += 1;
    console.error("Trainings nicht abgeglichen:", error);
  }
  return failed;
}

export async function usesTrainings(familyId: string) {
  return trainingUrl() !== null && await db.trainingLink.count({ where: { familyId } }) > 0;
}

/** Eltern sehen alle zugeordneten Personen, Kinder nur sich selbst, Betreuung nichts. */
export async function getTrainingPageData(params: { person?: string; month?: string }, now = new Date()) {
  const context = await requireFamilyAdminOrChild();
  const month = selectTrainingMonth(params.month, wallNow(now));
  const calendar = await loadTrainingCalendar(context.family.id, { childMemberId: context.childMemberId, ownMemberId: context.familyMemberId, person: params.person }, month);
  return { context, month, ...calendar };
}

/** Ohne eigene Rechteprüfung, siehe `getTrainingPageData`. */
export async function loadTrainingCalendar(familyId: string, scope: { childMemberId: string | null; ownMemberId?: string | null; person?: string }, { start, end }: { start: Date; end: Date }) {
  const url = trainingUrl();
  const link = url && await db.trainingLink.findUnique({ where: { familyId }, select: { token: true } });
  if (!url || !link) return { connected: false, people: [], person: null, days: {}, error: null };
  const people = await db.familyMember.findMany({
    where: { familyId, archivedAt: null, trainingPersonId: { not: null }, ...(scope.childMemberId ? { id: scope.childMemberId } : {}) },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, icon: true, trainingPersonId: true },
  });
  const person = people.find((member) => member.id === scope.person) ?? people.find((member) => member.id === scope.ownMemberId) ?? people[0];
  const shown = people.map(({ id: memberId, name: label, icon }) => ({ id: memberId, name: label, icon }));
  const result = (days: ReturnType<typeof groupTrainingDays>, error: SyncError | null) => ({ connected: true, people: shown, person: person?.id ?? null, days, error });
  if (!person) return result({}, null);
  const answer = await fetchAnswer(url, link.token, fromWallTime(start), 2);
  if (isSyncError(answer)) return result({}, answer);
  const data = calendarSchema.safeParse(answer).data;
  if (!data) return result({}, "format");
  // Nur die gewählte Person verlässt den Server.
  const mine = (item: { memberId: string }) => item.memberId === person.trainingPersonId;
  return result(groupTrainingDays(
    data.workouts.filter(mine).map(({ id: key, name: title, startedAt, durationSec, exercises }) => ({ id: key, name: title, startedAt, durationSec, exercises })),
    data.entries.filter(mine).map(({ id: key, name: title, at, sets, reps, durationSec }) => ({ id: key, name: title, at, sets, reps, durationSec })),
    start, end,
  ), null);
}

/** Trainingstage und Minuten dieser Woche je zugeordneter Person. Leer ohne Verbindung. */
export async function getWeekTrainings(familyId: string, memberId?: string, now = new Date()) {
  if (!await usesTrainings(familyId)) return [];
  const monday = fromWallTime(mondayOf(wallNow(now)));
  const members = await db.familyMember.findMany({
    where: { familyId, archivedAt: null, trainingPersonId: { not: null }, ...(memberId ? { id: memberId } : {}) },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, icon: true, trainings: { where: { endedAt: { gte: monday } }, orderBy: { endedAt: "desc" }, select: { endedAt: true, minutes: true } } },
  });
  return members.map(({ trainings, ...member }) => ({
    ...member,
    days: new Set(trainings.map((training) => toWallTime(training.endedAt).toISOString().slice(0, 10))).size,
    minutes: trainings.reduce((sum, training) => sum + training.minutes, 0),
  }));
}

export function trainingLabel({ days, minutes }: { days: number; minutes: number }) {
  if (days === 0) return "noch nicht";
  return `${days} ${days === 1 ? "Tag" : "Tage"} · ${minutes} Min.`;
}

export async function getTrainingSettings(familyId: string) {
  if (!trainingUrl()) return null;
  const [link, members] = await Promise.all([
    db.trainingLink.findUnique({ where: { familyId }, select: { people: true, lastSyncedAt: true, lastError: true } }),
    db.familyMember.findMany({ where: { familyId, archivedAt: null }, orderBy: [{ role: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, icon: true, trainingPersonId: true } }),
  ]);
  return { link: link ? { ...link, people: z.array(personSchema).catch([]).parse(link.people) } : null, members };
}

export async function connectTrainings(formData: FormData) {
  const { family } = await requireFamilyAdmin();
  const url = trainingUrl();
  const token = formData.get("token")?.toString().trim() ?? "";
  if (!url || !/^vv_[\w-]{43}$/.test(token)) redirect("/app/settings?error=training-key");
  // Erst prüfen, dann speichern: Ein Tippfehler ersetzt so keine laufende Verbindung.
  const answer = await fetchTrainings(url, token, new Date());
  if (typeof answer === "string") redirect(`/app/settings?error=training-${answer}`);

  await db.trainingLink.upsert({
    where: { familyId: family.id },
    create: { familyId: family.id, token, people: answer.members },
    update: { token, people: answer.members, lastError: null },
  });
  await db.familyMember.updateMany({ where: { familyId: family.id, archivedAt: { not: null } }, data: { trainingPersonId: null } });
  // Eindeutig gleiche Namen sind schon zugeordnet, den Rest wählen die Eltern.
  const members = await db.familyMember.findMany({ where: { familyId: family.id, archivedAt: null } });
  const same = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();
  for (const person of answer.members) {
    const matches = members.filter((member) => same(member.name, person.name));
    const unique = matches.length === 1 && answer.members.filter((other) => same(other.name, person.name)).length === 1;
    if (unique && !matches[0].trainingPersonId && !members.some((member) => member.trainingPersonId === person.id)) {
      await db.familyMember.update({ where: { id: matches[0].id }, data: { trainingPersonId: person.id } });
    }
  }
  await syncFamilyTrainings(family.id);
}

export async function saveTrainingPeople(formData: FormData) {
  const { family } = await requireFamilyAdmin();
  const settings = await getTrainingSettings(family.id);
  if (!settings?.link) redirect("/app/settings?error=training-key");
  const known = new Set(settings.link.people.map((person) => person.id));
  const chosen = settings.members.map((member) => ({ id: member.id, personId: formData.get(`person-${member.id}`)?.toString() || null }));
  const personIds = chosen.flatMap(({ personId }) => personId ?? []);
  if (personIds.some((personId) => !known.has(personId)) || new Set(personIds).size !== personIds.length) redirect("/app/settings?error=training-people");
  await db.$transaction([
    db.familyMember.updateMany({ where: { familyId: family.id }, data: { trainingPersonId: null } }),
    ...chosen.filter(({ personId }) => personId).map(({ id: memberId, personId }) => db.familyMember.update({ where: { id: memberId }, data: { trainingPersonId: personId } })),
  ]);
  await syncFamilyTrainings(family.id);
}

export async function disconnectTrainings() {
  const { family } = await requireFamilyAdmin();
  await db.$transaction([
    db.trainingLink.deleteMany({ where: { familyId: family.id } }),
    db.training.deleteMany({ where: { familyId: family.id } }),
    db.familyMember.updateMany({ where: { familyId: family.id }, data: { trainingPersonId: null } }),
  ]);
}
