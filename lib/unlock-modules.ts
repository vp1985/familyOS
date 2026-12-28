import { db } from "@/lib/db";
import { gatewayConfig, getCatalog, type Catalog } from "@/lib/unlock-gateway";

/** Zwei getrennte Schalter in den Einstellungen. Was aus oder nicht verbunden ist, zeigt FamilyOS nirgends. */
export type UnlockSwitches = { id: string; unlockDnsEnabled: boolean; unlockPhoneEnabled: boolean };

/** Kennung der Handyzeit in der Schnittstelle, siehe docs/freigabe.md. */
const PHONE = "phone";

export function unlockModules(family: Omit<UnlockSwitches, "id">, connected = gatewayConfig() !== null) {
  const dns = connected && family.unlockDnsEnabled;
  const phone = connected && family.unlockPhoneEnabled;
  return { dns, phone, any: dns || phone };
}
export type UnlockModules = ReturnType<typeof unlockModules>;

export const isCategoryActive = (category: { services: string[] }, modules: UnlockModules) => category.services.includes(PHONE) ? modules.phone : modules.dns;

/** Entfernt alles, was zu einem ausgeschalteten Modul gehört. */
export function limitCatalog(catalog: Catalog, modules: UnlockModules): Catalog {
  const services = catalog.services.filter((service) => service.kind === "phone" ? modules.phone : modules.dns);
  const known = new Set(services.map((service) => service.id));
  const devices = catalog.devices.map((device) => ({ ...device, ...(modules.phone ? {} : { account: null }), services: device.services.filter((id) => known.has(id)) }));
  return { ...catalog, services, accounts: modules.phone ? catalog.accounts : [], ...(modules.dns ? {} : { locks: undefined, lockPending: [] }), devices: devices.filter((device) => device.services.length > 0) };
}

/** Nur darüber wird geschaltet und eingestellt, deshalb gelten die Schalter auch am Server. */
export async function getActiveCatalog(family: UnlockSwitches) {
  const modules = unlockModules(family);
  const catalog = modules.any ? await getCatalog() : null;
  return catalog && limitCatalog(catalog, modules);
}

/**
 * Family Access gibt es nur einmal, die Verbindung gehört deshalb einer Familie. Sonst könnte sich ein Kind
 * als neue Familie registrieren und sich dort selbst alles erlauben. false, wenn sie schon vergeben ist.
 */
export async function saveUnlockModules(familyId: string, data: { unlockDnsEnabled: boolean; unlockPhoneEnabled: boolean }) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('familyos-unlock-modules'))`;
    if ((data.unlockDnsEnabled || data.unlockPhoneEnabled)
      && await tx.family.count({ where: { id: { not: familyId }, OR: [{ unlockDnsEnabled: true }, { unlockPhoneEnabled: true }] } }) > 0) return false;
    await tx.family.update({ where: { id: familyId }, data });
    return true;
  });
}

/** Pflichtaufgaben vor dem Freischalten braucht auch, wer noch den älteren Freigabe-Assistenten verbunden hat. */
export async function usesUnlockTasks(family: UnlockSwitches) {
  return unlockModules(family).any || await db.unlockBridge.count({ where: { familyId: family.id } }) > 0;
}
