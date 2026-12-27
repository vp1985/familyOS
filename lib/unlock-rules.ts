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

const SUGGESTIONS: [string, string[]][] = [
  ["Handyzeit", ["phone"]], ["Social Media", ["social-media"]], ["Snapchat", ["snapchat"]], ["YouTube", ["youtube"]],
  ["Filme und Serien", ["netflix", "prime-video"]], ["Roblox", ["roblox"]], ["PlayStation", ["playstation"]],
];

/** Vorschläge für Dienste, die angeboten werden und noch in keiner Kategorie stecken. */
export function suggestedCategories(catalog: Catalog, existing: { services: string[] }[] = []) {
  const used = new Set(existing.flatMap((category) => category.services));
  const known = new Set(catalog.services.map((service) => service.id).filter((id) => !used.has(id)));
  return SUGGESTIONS.map(([name, services]) => ({ name, services: services.filter((service) => known.has(service)) })).filter((category) => category.services.length > 0);
}

export function parseCategory(formData: FormData, catalog: Catalog) {
  const name = formData.get("name")?.toString().trim() ?? "";
  const services = [...new Set(formData.getAll("service").map(String))];
  const kinds = new Set(services.map((id) => catalog.services.find((service) => service.id === id)?.kind));
  if (!name || name.length > 40 || kinds.size !== 1 || kinds.has(undefined)) return null;
  return { name, services };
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
    if (Number.isNaN(minutesPerDay) || Number.isNaN(timesPerDay)) return null;
    if (minutesPerDay === 0) continue;
    const deviceIds = all("device");
    const [durations, extendDurations] = [all("duration"), all("extend")].map((list) => list.map(Number).sort((a, b) => a - b));
    const usable = devicesFor(category, catalog);
    if (deviceIds.length === 0 || !deviceIds.every((id) => usable.some((device) => device.id === id))) return null;
    if (![...durations, ...extendDurations].every((minutes) => catalog.durations.includes(minutes)) || !durations.some((minutes) => minutes <= minutesPerDay)) return null;
    rules.push({ categoryId: category.id, deviceIds, minutesPerDay, durations, extendDurations, timesPerDay: timesPerDay || null });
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
  await db.$transaction([
    db.familyMember.update({ where: { id: child.id }, data: hours }),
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
    const existing = await tx.unlockCategory.findMany({ where: { familyId: family.id }, select: { services: true } });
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
