import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { AppLimits, Catalog, DeviceLocks, UnlockOrder } from "../lib/unlock-gateway";

/** Nachgebautes Family Access für Tests und Entwicklung: `npx tsx tests/fake-family-access.ts 4010` */
export const fakeToken = "nur-fuer-tests-kein-echter-schluessel";
const online = ["youtube", "netflix", "prime-video", "social-media", "playstation"];
export const fakeCatalog: Catalog = {
  durations: [15, 30, 45, 60, 90, 120],
  dailyMinutes: 240,
  services: [
    { id: "phone", name: "Handyzeit", kind: "phone" }, { id: "youtube", name: "YouTube", kind: "service" }, { id: "netflix", name: "Netflix", kind: "service" },
    { id: "prime-video", name: "Prime Video", kind: "service" }, { id: "social-media", name: "Social Media", kind: "service" }, { id: "playstation", name: "PlayStation", kind: "service" },
  ],
  devices: [
    { id: "handy-mika", name: "Handy", owner: "Mika", services: ["phone"] },
    { id: "tablet-mika", name: "Tablet", owner: "Mika", services: online, account: "konto-mika", ownerId: "alle-mika" },
    { id: "konsole", name: "Konsole", owner: "Familie", services: online },
    { id: "tv", name: "Fernseher", owner: "Familie", services: online },
  ],
  accounts: [{
    id: "konto-mika", name: "Mika", synced: true, limits: {},
    apps: [{ id: "com.instagram.android", name: "Instagram", today: 12, week: 90 }, { id: "com.google.android.youtube", name: "YouTube", today: 0, week: 30 }, { id: "com.example.rechner", name: "Rechner", today: 1, week: 1 }],
  }],
  locks: {}, lockPending: [],
};

export async function startFakeFamilyAccess(port = 0, delay = 0) {
  const state = { orders: [] as UnlockOrder[], limits: {} as AppLimits, locks: {} as DeviceLocks, reply: null as null | { status: number; body: string } };
  const server = createServer(async (request, response) => {
    const send = (status: number, body: string) => response.writeHead(status, { "Content-Type": "application/json" }).end(body);
    if (request.headers.authorization !== `Bearer ${fakeToken}`) return send(401, "{}");
    if (!["/api/familyos", "/api/familyos/apps", "/api/familyos/locks"].includes(request.url ?? "")) return send(404, "{}");
    if (request.method === "GET") return send(200, JSON.stringify({ ...fakeCatalog, locks: state.locks, accounts: fakeCatalog.accounts.map((account) => ({ ...account, limits: state.limits[account.id] ?? {} })) }));
    let body = "";
    for await (const chunk of request) body += chunk;
    if (request.url !== "/api/familyos") {
      if (state.reply) return send(state.reply.status, state.reply.body);
      const data = JSON.parse(body);
      if (data.limits) state.limits = data.limits;
      if (data.locks) state.locks = data.locks;
      return send(200, "{}");
    }
    const order = JSON.parse(body) as UnlockOrder;
    state.orders.push(order);
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (state.reply) return send(state.reply.status, state.reply.body);
    send(200, JSON.stringify({ status: "confirmed", endsAt: new Date(Date.now() + order.minutes * 60_000).toISOString() }));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}

if (process.argv[1]?.endsWith("fake-family-access.ts")) {
  void startFakeFamilyAccess(Number(process.argv[2] ?? 4010), 2000).then(({ url }) => console.log(`FAMILYOS_UNLOCK_URL=${url}\nFAMILYOS_UNLOCK_TOKEN=${fakeToken}`));
}
