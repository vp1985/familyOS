import { announceUnlock } from "@/lib/push-events";
import { findUnlockBridge, getUnlockTasks, parseBridgeRequest, recordUnlock, reportTasksDone } from "@/lib/unlocks";

const NO_STORE = { "Cache-Control": "no-store" };
const refuse = (status: number) => new Response(null, { status, headers: NO_STORE });

async function openTasks(familyId: string, childId: string) {
  const tasks = await getUnlockTasks(familyId, childId);
  return tasks ? Response.json({ tasks }, { headers: NO_STORE }) : refuse(404);
}

/** Schnittstelle für den Freigabe-Assistenten, beschrieben in docs/freigabe.md. */
export async function GET(request: Request) {
  const access = await findUnlockBridge(request.headers.get("authorization"));
  if (!access) return refuse(401);
  return openTasks(access.familyId, new URL(request.url).searchParams.get("child") ?? "");
}

export async function POST(request: Request) {
  const access = await findUnlockBridge(request.headers.get("authorization"));
  if (!access) return refuse(401);
  const input = parseBridgeRequest(await request.json().catch(() => null));
  if (!input) return refuse(400);
  if (input.type === "done") {
    await reportTasksDone(access, input.child, input.tasks);
    return openTasks(access.familyId, input.child);
  }
  const unlock = await recordUnlock(access.familyId, input);
  if (!unlock) return refuse(400);
  if (unlock.isNew) announceUnlock(access.familyId, unlock.id);
  return Response.json({ recorded: true }, { headers: NO_STORE });
}
