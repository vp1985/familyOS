import { sendAppLimits, type AppLimits, type Catalog } from "@/lib/unlock-gateway";
import { ruleDevices } from "@/lib/unlock-rules";

/** Tageslimits einzelner Apps am Handy. Family Link führt sie je Kind, nicht je Gerät. */
type Child = { unlockAccount: string | null; unlockRules: { categoryId: string; deviceIds: string[]; baseMinutes: number }[] };
type Category = { id: string; services: string[]; apps: string[] };

/** Ein Limit gibt es nur, wo das Kind die Kategorie auf einem eigenen Gerät freischalten darf. Sonst ließe es sich nie anheben. */
export function limitsApps(rule: { deviceIds: string[] }, category: { services: string[]; apps: string[] }, account: string | null, catalog: Catalog) {
  return account !== null && category.apps.length > 0 && ruleDevices(rule, category, catalog).some((device) => device.account === account);
}

export function wantedLimits(children: Child[], categories: Category[], catalog: Catalog): AppLimits {
  return Object.fromEntries(catalog.accounts.map((account) => {
    const rules = children.filter((child) => child.unlockAccount === account.id).flatMap((child) => child.unlockRules);
    return [account.id, Object.fromEntries(categories.flatMap((category) => {
      const rule = rules.find((entry) => entry.categoryId === category.id && limitsApps(entry, category, account.id, catalog));
      return rule ? category.apps.map((app) => [app, rule.baseMinutes]) : [];
    }))];
  }));
}

const same = (a: Record<string, number>, b: Record<string, number>) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([app, minutes]) => b[app] === minutes);

/** Gleicht Family Access an, sobald etwas abweicht. Gibt die Kinder zurück, deren Limits am Handy noch nicht stimmen. */
export async function syncAppLimits(children: Child[], categories: Category[], catalog: Catalog) {
  if (catalog.accounts.length === 0) return [];
  const wanted = wantedLimits(children, categories, catalog);
  const changed = catalog.accounts.some((account) => !same(wanted[account.id], account.limits));
  if (changed) await sendAppLimits(wanted);
  return catalog.accounts.filter((account) => Object.keys(wanted[account.id]).length > 0 && (!account.synced || !same(wanted[account.id], account.limits))).map((account) => account.name);
}

/** Am Handy genutzte Minuten je Kategorie. */
export function appUsage(categories: (Category & { name: string })[], account: Catalog["accounts"][number] | undefined) {
  if (!account) return [];
  return categories.map((category) => {
    const apps = account.apps.filter((app) => category.apps.includes(app.id));
    return { id: category.id, name: category.name, today: apps.reduce((sum, app) => sum + app.today, 0), week: apps.reduce((sum, app) => sum + app.week, 0) };
  }).filter((row) => row.week > 0).sort((a, b) => b.week - a.week);
}
