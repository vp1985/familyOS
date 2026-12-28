import { sendDeviceLocks, type Catalog, type DeviceLocks } from "@/lib/unlock-gateway";
import { devicesFor } from "@/lib/unlock-rules";

/** Dienste, die ohne Freischalten gesperrt sind, je Gerät oder für alle Geräte eines Kindes. Gesperrt wird per DNS. */
type Child = { unlockRules: { categoryId: string; deviceIds: string[]; locked: boolean }[] };
type Category = { id: string; services: string[] };

export function wantedLocks(children: Child[], categories: Category[], catalog: Catalog): DeviceLocks {
  const locks = new Map<string, Set<string>>();
  for (const rule of children.flatMap((child) => child.unlockRules)) {
    const category = categories.find((entry) => entry.id === rule.categoryId);
    if (!rule.locked || !category || category.services.includes("phone")) continue;
    const devices = devicesFor(category, catalog);
    // Unbekannte Ziele lehnt Family Access ab, z. B. ein Gerät, das es nicht mehr gibt.
    for (const target of rule.deviceIds.filter((id) => devices.some((device) => device.id === id || device.ownerId === id))) {
      locks.set(target, new Set([...(locks.get(target) ?? []), ...category.services]));
    }
  }
  return Object.fromEntries([...locks].map(([target, services]) => [target, [...services].sort()]));
}

const text = (locks: DeviceLocks) => JSON.stringify(Object.entries(locks).map(([target, services]) => [target, [...services].sort()]).sort(([a], [b]) => String(a).localeCompare(String(b))));

/** Gleicht Family Access an, sobald etwas abweicht. Gibt die Geräte zurück, auf denen es noch nicht stimmt. */
export async function syncDeviceLocks(children: Child[], categories: Category[], catalog: Catalog) {
  if (!catalog.locks) return [];
  const wanted = wantedLocks(children, categories, catalog);
  const changed = text(wanted) !== text(catalog.locks);
  if (changed) await sendDeviceLocks(wanted);
  const targets = new Set(changed ? [...Object.keys(wanted), ...Object.keys(catalog.locks)] : []);
  return catalog.devices
    .filter((device) => !device.services.includes("phone") && (catalog.lockPending.includes(device.id) || targets.has(device.id) || targets.has(device.ownerId ?? "")))
    .map((device) => `${device.owner}, ${device.name}`);
}
