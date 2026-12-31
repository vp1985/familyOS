import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** Nachgebautes VeraVital für Tests und Entwicklung: `npx tsx tests/fake-veravital.ts 4020` */
export const fakeTrainingToken = `vv_${"t".repeat(43)}`;
type Workout = { id: string; memberId: string; name: string; startedAt: string; endedAt: string; durationSec: number };

export function workout(id: string, memberId: string, endedAt: Date, minutes = 30): Workout {
  return { id, memberId, name: "Ganzkörper", startedAt: new Date(endedAt.getTime() - minutes * 60_000).toISOString(), endedAt: endedAt.toISOString(), durationSec: minutes * 60 };
}

export async function startFakeVeraVital(port = 0) {
  const state = { members: [{ id: "vv-mika", name: "Mika" }, { id: "vv-alex", name: "Alex" }], workouts: [] as Workout[], reply: null as null | { status: number; body: string }, asked: [] as string[] };
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "", "http://localhost");
    const send = (status: number, body: string) => response.writeHead(status, { "Content-Type": "application/json" }).end(body);
    if (request.headers.authorization !== `Bearer ${fakeTrainingToken}`) return send(401, "{}");
    if (url.pathname !== "/api/familyos/workouts" || !url.searchParams.get("since")) return send(400, "{}");
    state.asked.push(url.searchParams.get("since")!);
    if (state.reply) return send(state.reply.status, state.reply.body);
    send(200, JSON.stringify({ version: 1, members: state.members, workouts: state.workouts }));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}

if (process.argv[1]?.endsWith("fake-veravital.ts")) {
  void startFakeVeraVital(Number(process.argv[2] ?? 4020)).then(({ url, state }) => {
    state.workouts.push(workout("demo-1", "vv-mika", new Date()), workout("demo-2", "vv-alex", new Date(), 45));
    console.log(`VERAVITAL_URL=${url}\nSchlüssel: ${fakeTrainingToken}`);
  });
}
