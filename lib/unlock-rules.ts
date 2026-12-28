import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireFamilyAdmin } from "@/lib/family-context";
import type { Catalog } from "@/lib/unlock-gateway";
import { getActiveCatalog } from "@/lib/unlock-modules";

/** Was Eltern fürs Freischalten einstellen: Kategorien, Regeln je Kind und Obergrenzen je Gerät. */
type Category = { id: string; services: string[] };

/** Ein Gerät passt, wenn sich dort alles aus der Kategorie schalten lässt. */
export function devicesFor(category: { services: string[] }, catalog: Catalog) {
  return category.services.length === 0 ? [] : catalog.devices.filter((device) => category.services.every((service) => device.services.includes(service)));
}

/** Geräte einer Regel. Sie kann Geräte einzeln nennen oder alle eines Kindes, dann auch später dazugekommene. */
export function ruleDevices(rule: { deviceIds: string[] }, category: { services: string[] }, catalog: Catalog) {
  return devicesFor(category, catalog).filter((device) => rule.deviceIds.includes(device.id) || (device.ownerId && rule.deviceIds.includes(device.ownerId)));
}

const SUGGESTIONS: [string, string[], string[]][] = [
  ["Handyzeit", ["phone"], []],
  ["Social Media", ["social-media"], ["com.instagram.android", "com.zhiliaoapp.musically", "com.pinterest", "com.facebook.katana"]],
  ["Snapchat", ["snapchat"], ["com.snapchat.android"]],
  ["YouTube", ["youtube"], ["com.google.android.youtube"]],
  ["Filme und Serien", ["netflix", "prime-video"], ["com.netflix.mediaclient", "com.amazon.avod.thirdpartyclient"]],
  ["Roblox", ["roblox"], ["com.roblox.client"]],
  ["PlayStation", ["playstation"], []],
  ["KI", ["claude", "chatgpt", "gemini", "copilot"], ["com.anthropic.claude", "com.openai.chatgpt", "com.google.android.apps.bard", "com.microsoft.copilot"]],
];
const APP_NAMES: Record<string, string> = {
  "com.instagram.android": "Instagram", "com.zhiliaoapp.musically": "TikTok", "com.pinterest": "Pinterest", "com.facebook.katana": "Facebook", "com.snapchat.android": "Snapchat",
  "com.google.android.youtube": "YouTube", "com.netflix.mediaclient": "Netflix", "com.amazon.avod.thirdpartyclient": "Prime Video", "com.roblox.client": "Roblox",
  "com.anthropic.claude": "Claude", "com.openai.chatgpt": "ChatGPT", "com.google.android.apps.bard": "Gemini", "com.microsoft.copilot": "Copilot",
};

/** Alle Apps der Kinderhandys und dazu die schon zugeordneten, auch wenn sie gerade nirgends installiert sind. */
export function appChoices(catalog: Catalog, assigned: string[] = []) {
  const names = new Map(assigned.map((app) => [app, APP_NAMES[app] ?? app]));
  for (const account of catalog.accounts) for (const app of account.apps) names.set(app.id, app.name);
  return [...names].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "de"));
}

/** Vorschläge für Dienste, die angeboten werden und noch in keiner Kategorie stecken. */
export function suggestedCategories(catalog: Catalog, existing: { services: string[]; apps?: string[] }[] = []) {
  const used = new Set(existing.flatMap((category) => category.services));
  const known = new Set(catalog.services.map((service) => service.id).filter((id) => !used.has(id)));
  const taken = new Set(existing.flatMap((category) => category.apps ?? []));
  return SUGGESTIONS.map(([name, services, apps]) => ({ name, services: services.filter((service) => known.has(service)), apps: catalog.accounts.length > 0 ? apps.filter((app) => !taken.has(app)) : [] })).filter((category) => category.services.length > 0);
}

export function parseCategory(formData: FormData, catalog: Catalog) {
  const name = formData.get("name")?.toString().trim() ?? "";
  const services = [...new Set(formData.getAll("service").map(String))];
  const kinds = new Set(services.map((id) => catalog.services.find((service) => service.id === id)?.kind));
  if (!name || name.length > 40 || kinds.size !== 1 || kinds.has(undefined)) return null;
  // Ohne App-Limits zeigt das Formular keine Apps. Dann bleibt die Zuordnung, wie sie war.
  if (catalog.accounts.length === 0) return { name, services };
  const apps = kinds.has("phone") ? [] : [...new Set(formData.getAll("app").map(String))];
  if (apps.length > 50 || !apps.every((app) => app.length <= 150 && /^[A-Za-z]\w*(\.\w+)+$/.test(app))) return null;
  return { name, services, apps };
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Ganze Zahl von 0 bis max, leer ist 0. NaN bei allem anderen. */
function count(formData: FormData, name: string, max: number) {
  const text = formData.get(name)?.toString().trim() || "0";
  return /^\d{1,4}$/.test(text) && Number(text) <= max ? Number(text) : NaN;
}

/** Liest die Regeln eines Kindes. Leer oder 0 Minuten heißt: nicht erlaubt. null bei ungültigen Angaben. */
export function parseUnlockRules(formData: FormData, categories: Category[], catalog: Catalog) {
  const unlockFrom = formData.get("unlockFrom")?.toString() ?? "";
  const unlockUntil = formData.get("unlockUntil")?.toString() ?? "";
  if (!CLOCK.test(unlockFrom) || !CLOCK.test(unlockUntil) || unlockFrom >= unlockUntil) return null;
  const rules = [];
  for (const category of categories) {
    const all = (name: string) => [...new Set(formData.getAll(`${name}|${category.id}`).map(String))];
    const minutesPerDay = count(formData, `minutes|${category.id}`, 480);
    const timesPerDay = count(formData, `times|${category.id}`, 20);
    const baseMinutes = count(formData, `base|${category.id}`, 480);
    if ([minutesPerDay, timesPerDay, baseMinutes].some(Number.isNaN)) return null;
    if (minutesPerDay === 0) continue;
    const deviceIds = all("device");
    const [durations, extendDurations] = [all("duration"), all("extend")].map((list) => list.map(Number).sort((a, b) => a - b));
    const usable = devicesFor(category, catalog);
    if (deviceIds.length === 0 || !deviceIds.every((id) => usable.some((device) => device.id === id || device.ownerId === id))) return null;
    if (![...durations, ...extendDurations].every((minutes) => catalog.durations.includes(minutes)) || !durations.some((minutes) => minutes <= minutesPerDay)) return null;
    rules.push({ categoryId: category.id, deviceIds, minutesPerDay, durations, extendDurations, timesPerDay: timesPerDay || null, baseMinutes, locked: formData.has(`locked|${category.id}`) });
  }
  return { unlockFrom, unlockUntil, rules };
}

async function requireCatalog() {
  const { family } = await requireFamilyAdmin();
  const catalog = await getActiveCatalog(family);
  if (!catalog) redirect("/app/unlock?error=unlock-offline");
  return { family, catalog };
}

export async function saveUnlockRules(formData: FormData) {
  const { family, catalog } = await requireCatalog();
  const childId = formData.get("childId")?.toString() ?? "";
  const [child, categories] = await Promise.all([
    db.familyMember.findFirst({ where: { id: childId, familyId: family.id, role: "child", archivedAt: null }, select: { id: true } }),
    db.unlockCategory.findMany({ where: { familyId: family.id } }),
  ]);
  if (!child) redirect("/app/unlock?error=invalid-child");
  // Regeln für Kategorien, die das Formular nicht kannte oder die gerade kein Gerät haben, bleiben unberührt.
  const shown = categories.filter((category) => formData.has(`minutes|${category.id}`) && devicesFor(category, catalog).length > 0);
  const parsed = parseUnlockRules(formData, shown, catalog);
  if (!parsed) redirect("/app/unlock?error=invalid-unlock-rules");
  const { rules, ...hours } = parsed;
  const account = formData.get("account")?.toString();
  if (account && !catalog.accounts.some((entry) => entry.id === account)) redirect("/app/unlock?error=invalid-unlock-rules");
  if (account && await db.familyMember.count({ where: { unlockAccount: account, familyId: family.id, archivedAt: null, id: { not: child.id } } }) > 0) redirect("/app/unlock?error=unlock-account-taken");
  await db.$transaction([
    db.familyMember.update({ where: { id: child.id }, data: { ...hours, ...(account !== undefined ? { unlockAccount: account || null } : {}) } }),
    db.unlockRule.deleteMany({ where: { familyMemberId: child.id, categoryId: { in: shown.map((category) => category.id) } } }),
    db.unlockRule.createMany({ data: rules.map((rule) => ({ ...rule, familyId: family.id, familyMemberId: child.id })) }),
  ]);
}

/** Legt eine Kategorie an oder ändert sie. */
export async function saveUnlockCategory(formData: FormData) {
  const { family, catalog } = await requireCatalog();
  const data = parseCategory(formData, catalog);
  if (!data) redirect("/app/unlock?error=invalid-unlock-category");
  const id = formData.get("categoryId")?.toString();
  if (data.apps?.length && await db.unlockCategory.count({ where: { familyId: family.id, apps: { hasSome: data.apps }, ...(id ? { id: { not: id } } : {}) } }) > 0) redirect("/app/unlock?error=unlock-app-taken");
  if (id) await db.unlockCategory.updateMany({ where: { id, familyId: family.id }, data });
  else await db.unlockCategory.create({ data: { ...data, familyId: family.id } });
}

export async function deleteUnlockCategory(categoryId: string) {
  const { family } = await requireFamilyAdmin();
  await db.unlockCategory.deleteMany({ where: { id: categoryId, familyId: family.id } });
}

export async function addSuggestedCategories() {
  const { family, catalog } = await requireCatalog();
  await db.$transaction(async (tx) => {
    // Ein Doppelklick wartet hier und findet die Kategorien dann vor.
    await tx.$queryRaw`SELECT "id" FROM "Family" WHERE "id" = ${family.id} FOR NO KEY UPDATE`;
    const existing = await tx.unlockCategory.findMany({ where: { familyId: family.id }, select: { services: true, apps: true } });
    const now = Date.now();
    await tx.unlockCategory.createMany({ data: suggestedCategories(catalog, existing).map((category, index) => ({ ...category, familyId: family.id, createdAt: new Date(now + index) })) });
  });
}

/** Leer oder 0 hebt die Obergrenze auf. */
export async function saveDeviceLimits(formData: FormData) {
  const { family, catalog } = await requireCatalog();
  const devices = catalog.devices.filter((device) => formData.has(`limit|${device.id}`));
  const limits = devices.map((device) => ({ familyId: family.id, deviceId: device.id, minutesPerDay: count(formData, `limit|${device.id}`, 1440) }));
  if (limits.some((limit) => Number.isNaN(limit.minutesPerDay))) redirect("/app/unlock?error=invalid-unlock-rules");
  await db.$transaction([
    db.unlockDeviceLimit.deleteMany({ where: { familyId: family.id, deviceId: { in: devices.map((device) => device.id) } } }),
    db.unlockDeviceLimit.createMany({ data: limits.filter((limit) => limit.minutesPerDay > 0) }),
  ]);
}
