import { z } from "zod";

/**
 * Verbindung zu Family Access. Dort werden DNS und Family Link geschaltet und pünktlich wieder gesperrt.
 * FamilyOS entscheidet, wer was darf. Die Schnittstelle beschreibt docs/freigabe.md.
 */
const id = z.string().regex(/^[^|]{1,64}$/);
const name = z.string().trim().min(1).max(80);
const appLimits = z.record(z.string(), z.number().int());
const catalogSchema = z.object({
  durations: z.array(z.number().int().min(1).max(480)).min(1).max(20),
  /** Obergrenze von Family Access je Gerät und Dienst. */
  dailyMinutes: z.number().int().min(1).max(1440),
  services: z.array(z.object({ id, name, kind: z.enum(["phone", "service"]) })).max(50),
  devices: z.array(z.object({ id, name, owner: name, services: z.array(id), account: id.nullish(), ownerId: id.nullish() })).max(100),
  /** Family-Link-Konten der Kinder. Leer, solange Family Access keine App-Limits setzen kann. */
  accounts: z.array(z.object({
    id, name, synced: z.boolean(), limits: appLimits,
    apps: z.array(z.object({ id: z.string().max(150), name: z.string(), today: z.number(), week: z.number() })),
  })).max(30).default([]),
  /** Ohne Freischalten gesperrte Dienste je Gerät oder Kind. Fehlt, wenn Family Access das nicht kann. */
  locks: z.record(z.string(), z.array(z.string())).optional(),
  /** Geräte, auf denen die Sperren noch nicht stimmen. */
  lockPending: z.array(z.string()).default([]),
});
export type Catalog = z.infer<typeof catalogSchema>;
export type UnlockOrder = { key: string; services: string[]; device: string; minutes: number; apps?: string[] };
/** Grundzeit je Konto und App. */
export type AppLimits = Record<string, Record<string, number>>;
export type DeviceLocks = Record<string, string[]>;
export type UnlockOutcome = { status: "confirmed"; endsAt: Date } | { status: "failed" | "unknown" };
export type Gateway = (order: UnlockOrder) => Promise<UnlockOutcome>;

const answerSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("confirmed"), endsAt: z.iso.datetime() }),
  z.object({ status: z.literal("failed") }),
  z.object({ status: z.literal("unknown") }),
]);

/** Der Schlüssel darf nur verschlüsselt das Gerät verlassen. */
export function gatewayConfig(env: Partial<Record<string, string>> = process.env) {
  const url = URL.parse(env.FAMILYOS_UNLOCK_URL ?? "");
  const token = env.FAMILYOS_UNLOCK_TOKEN ?? "";
  const local = url?.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  if (!url || (url.protocol !== "https:" && !local) || !/^[\w-]{20,200}$/.test(token)) return null;
  return { url: new URL("/api/familyos", url), token };
}

function request(config: NonNullable<ReturnType<typeof gatewayConfig>>, seconds: number, init: RequestInit = {}, path = "") {
  return fetch(config.url + path, {
    ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(seconds * 1000),
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
  });
}

/** Was lässt sich schalten? null, wenn Family Access nicht verbunden oder nicht erreichbar ist. */
export async function getCatalog(): Promise<Catalog | null> {
  const config = gatewayConfig();
  if (!config) return null;
  try {
    const response = await request(config, 5);
    return response.ok ? catalogSchema.parse(await response.json()) : null;
  } catch (error) {
    console.error("Family Access nicht erreichbar:", (error as Error).name);
    return null;
  }
}

/** Ersetzt den ganzen Stand. Das darf wiederholt werden, weil Sollwerte und keine Zuschläge gesendet werden. */
async function replace(path: string, body: object) {
  const config = gatewayConfig();
  if (!config) return false;
  try {
    const response = await request(config, 5, { method: "POST", body: JSON.stringify(body) }, path);
    // 404: Family Access ist nicht mehr verbunden und hat dann selbst alles zurückgenommen.
    return response.ok || response.status === 404;
  } catch (error) {
    console.error(`Family Access ${path} nicht übernommen:`, (error as Error).name);
    return false;
  }
}
export const sendAppLimits = (limits: AppLimits) => replace("/apps", { limits });
export const sendDeviceLocks = (locks: DeviceLocks) => replace("/locks", { locks });

/** Sendet genau einmal. Bonuszeit addiert sich, darum gilt alles ohne klare Antwort als unklar und wird nie wiederholt. */
export const sendUnlock: Gateway = async (order) => {
  const config = gatewayConfig();
  if (!config) return { status: "failed" };
  try {
    const response = await request(config, 150, { method: "POST", body: JSON.stringify(order) });
    if (response.status >= 400 && response.status < 500) return { status: "failed" };
    if (!response.ok) return { status: "unknown" };
    const answer = answerSchema.parse(await response.json());
    return answer.status === "confirmed" ? { status: "confirmed", endsAt: new Date(answer.endsAt) } : answer;
  } catch (error) {
    console.error("Freischaltung ohne klare Antwort:", (error as Error).name);
    return { status: "unknown" };
  }
};
