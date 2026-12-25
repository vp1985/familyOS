import { checkOnBoard, getBoardAccess, getBoardData, parseBoardCheck } from "@/lib/board";
import { announceBoardTask } from "@/lib/push-events";

const NO_STORE = { "Cache-Control": "no-store" };
const refuse = (status: number) => new Response(null, { status, headers: NO_STORE });

/** Eigene Adresse statt Server Action: Die Tafel bleibt wochenlang offen und muss Updates des Servers überstehen. */
export async function GET() {
  const access = await getBoardAccess();
  return access ? Response.json(await getBoardData(access.familyId), { headers: NO_STORE }) : refuse(401);
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return refuse(403);
  const access = await getBoardAccess();
  if (!access) return refuse(401);
  const check = parseBoardCheck(await request.json().catch(() => null));
  if (!check) return refuse(400);
  // Hat es jemand anderes schon erledigt, reicht der neue Stand als Antwort.
  if (await checkOnBoard(access, check) && check.kind === "task") announceBoardTask(access.familyId, check.id);
  return Response.json(await getBoardData(access.familyId), { headers: NO_STORE });
}
