import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Catalog, UnlockOrder } from "../lib/unlock-gateway";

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
    { id: "tablet-mika", name: "Tablet", owner: "Mika", services: online },
    { id: "konsole", name: "Konsole", owner: "Familie", services: online },
    { id: "tv", name: "Fernseher", owner: "Familie", services: online },
  ],
};

export async function startFakeFamilyAccess(port = 0, delay = 0) {
  const state = { orders: [] as UnlockOrder[], reply: null as null | { status: number; body: string } };
  const server = createServer(async (request, response) => {
    const send = (status: number, body: string) => response.writeHead(status, { "Content-Type": "application/json" }).end(body);
    if (request.headers.authorization !== `Bearer ${fakeToken}`) return send(401, "{}");
    if (request.url !== "/api/familyos") return send(404, "{}");
    if (request.method === "GET") return send(200, JSON.stringify(fakeCatalog));
    let body = "";
    for await (const chunk of request) body += chunk;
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
