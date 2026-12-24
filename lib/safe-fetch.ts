import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const internalAddresses = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) internalAddresses.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96]] as const) {
  internalAddresses.addSubnet(address, prefix, "ipv6");
}

export function isInternalAddress(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return isInternalAddress(mapped[1]);
  const version = isIP(address);
  return version === 0 || internalAddresses.check(address, version === 6 ? "ipv6" : "ipv4");
}

async function assertPublicHost(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Nur http- und https-Adressen sind erlaubt.");
  // Für einen eigenen Kalenderserver im Heimnetz (z. B. Nextcloud) bewusst abschaltbar.
  if (process.env.FAMILYOS_ALLOW_PRIVATE_CALENDAR_HOSTS === "true") return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((entry) => entry.address);
  if (addresses.length === 0 || addresses.some(isInternalAddress)) throw new Error("Interne Adressen sind für Kalender nicht erlaubt.");
}

/** Lädt Text von einer nutzereigenen Adresse, ohne dass darüber interne Dienste erreichbar werden. */
export async function fetchPublicText(address: string): Promise<string> {
  let url = new URL(address);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    await assertPublicHost(url);
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "FamilyOS Calendar Import" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) throw new Error(`Kalender konnte nicht geladen werden (${response.status})`);

    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = response.body?.getReader();
    for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
      const chunk = part.value;
      size += chunk.byteLength;
      if (size > MAX_BYTES) throw new Error("Der Kalender ist größer als 5 MB.");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new Error("Der Kalender leitet zu oft weiter.");
}
