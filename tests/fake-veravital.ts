import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** Nachgebautes VeraVital für Tests und Entwicklung: `npx tsx tests/fake-veravital.ts 4020` */
export const fakeTrainingToken = `vv_${"t".repeat(43)}`;
type Workout = { id: string; memberId: string; name: string; startedAt: string; endedAt: string; durationSec: number; exercises?: Array<{ name: string; sets: Array<{ reps: number | null; weightKg: number | null; durationSec: number | null }> }> };
type Entry = { id: string; memberId: string; name: string; at: string; sets: number | null; reps: number | null; durationSec: number | null };

export function workout(id: string, memberId: string, endedAt: Date, minutes = 30): Workout {
  return { id, memberId, name: "Ganzkörper", startedAt: new Date(endedAt.getTime() - minutes * 60_000).toISOString(), endedAt: endedAt.toISOString(), durationSec: minutes * 60 };
}

export async function startFakeVeraVital(port = 0) {
  const state = { members: [{ id: "vv-mika", name: "Mika" }, { id: "vv-alex", name: "Alex" }], workouts: [] as Workout[], entries: [] as Entry[], versions: [1, 2], reply: null as null | { status: number; body: string }, asked: [] as string[] };
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "", "http://localhost");
    const send = (status: number, body: string) => response.writeHead(status, { "Content-Type": "application/json" }).end(body);
    if (request.headers.authorization !== `Bearer ${fakeTrainingToken}`) return send(401, "{}");
    if (url.pathname !== "/api/familyos/workouts" || !url.searchParams.get("since")) return send(400, "{}");
    state.asked.push(url.searchParams.get("since")!);
    if (state.reply) return send(state.reply.status, state.reply.body);
    // Wie VeraVital: Ein alter Stand kennt den Parameter nicht und antwortet mit Version 1.
    if (url.searchParams.get("version") === "2" && state.versions.includes(2)) {
      return send(200, JSON.stringify({ version: 2, members: state.members, workouts: state.workouts.map((item) => ({ ...item, exercises: item.exercises ?? [] })), entries: state.entries }));
    }
    send(200, JSON.stringify({ version: 1, members: state.members, workouts: state.workouts.map((item) => ({ ...item, exercises: undefined })) }));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}

if (process.argv[1]?.endsWith("fake-veravital.ts")) {
  void startFakeVeraVital(Number(process.argv[2] ?? 4020)).then(({ url, state }) => {
    const sets = (count: number, reps: number | null, weightKg: number | null, durationSec: number | null = null) => Array.from({ length: count }, () => ({ reps, weightKg, durationSec }));
    const exercises = [{ name: "Kniebeugen", sets: [...sets(2, 10, 40), ...sets(1, 8, 42.5)] }, { name: "Unterarmstütz", sets: sets(3, null, null, 45) }];
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
    state.workouts.push({ ...workout("demo-1", "vv-mika", new Date()), exercises }, { ...workout("demo-2", "vv-alex", new Date(), 45), exercises });
    for (const days of [2, 5, 9, 33, 36]) state.workouts.push({ ...workout(`demo-a${days}`, "vv-alex", daysAgo(days), 45), exercises });
    state.entries.push({ id: "demo-e1", memberId: "vv-alex", name: "Dehnen", at: daysAgo(0).toISOString(), sets: null, reps: null, durationSec: 600 }, { id: "demo-e2", memberId: "vv-alex", name: "Joggen", at: daysAgo(34).toISOString(), sets: null, reps: null, durationSec: 1800 });
    console.log(`VERAVITAL_URL=${url}\nSchlüssel: ${fakeTrainingToken}`);
  });
}
