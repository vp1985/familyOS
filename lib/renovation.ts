import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOneChanged } from "@/lib/owned-record";
import { requireFamilyAdmin } from "@/lib/family-context";
import { floorPlanWalls, lShapePoints, markerTypeLabel, markerTypes, openingAreaM2, parsePoints, pointOnWall, rectanglePoints } from "@/lib/floorplan";
import { parseEuroToCents } from "@/lib/money";

const renovationTaskStatuses = ["OPEN", "PLANNED", "IN_PROGRESS", "BLOCKED", "DONE", "ARCHIVED"] as const;
export type RenovationTaskStatusValue = (typeof renovationTaskStatuses)[number];

const renovationProjectInputSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  budget: z.string().trim().optional(),
});

const renovationRoomInputSchema = z.object({
  name: z.string().trim().min(2),
  category: z.string().trim().optional(),
  lengthM: z.string().trim().optional(),
  widthM: z.string().trim().optional(),
  heightM: z.string().trim().optional(),
});

const renovationWorkPackageInputSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  roomId: z.string().trim().optional(),
});

const renovationTaskInputSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  status: z.enum(renovationTaskStatuses).optional(),
  blockerNote: z.string().trim().optional(),
  roomId: z.string().trim().optional(),
  workPackageId: z.string().trim().optional(),
});

const renovationTaskStatusInputSchema = z.object({
  taskId: z.string().trim().min(1),
  status: z.enum(renovationTaskStatuses),
});

type InvalidInput = { success: false };

export type RenovationPoint = { x: number; y: number };

export type RectangleRoomMetricInput = {
  lengthM: number;
  widthM: number;
  heightM: number;
  openingAreaM2?: number;
  coats?: number;
  paintCoverageM2PerLiter?: number;
  flooringWastePercent?: number;
};

export type RenovationProgressTask = { status: RenovationTaskStatusValue | string };

function invalid(): InvalidInput {
  return { success: false };
}

export function isInvalidInput<T>(input: T | InvalidInput): input is InvalidInput {
  return typeof input === "object" && input !== null && "success" in input && input.success === false;
}

function emptyToNull(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round1(value: number) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function parseMetersToMillimeters(value?: string) {
  if (!value?.trim()) return null;
  const normalized = value.trim().replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 1000);
}

export function renovationTaskStatusLabel(status: RenovationTaskStatusValue | string) {
  if (status === "DONE") return "Erledigt";
  if (status === "BLOCKED") return "Blockiert";
  if (status === "IN_PROGRESS") return "Läuft";
  if (status === "PLANNED") return "Geplant";
  if (status === "ARCHIVED") return "Archiviert";
  return "Offen";
}

export function renovationProjectStatusLabel(status: string) {
  if (status === "DONE") return "Abgeschlossen";
  if (status === "PAUSED") return "Pausiert";
  if (status === "PLANNED") return "Geplant";
  if (status === "ARCHIVED") return "Archiviert";
  return "Aktiv";
}

export function parseRenovationProjectInput(input: { title?: string; description?: string; budget?: string }) {
  const parsed = renovationProjectInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  const budgetCents = parsed.data.budget ? parseEuroToCents(parsed.data.budget) : null;
  if (budgetCents !== null && budgetCents < 0) return invalid();

  return {
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    budgetCents: budgetCents && budgetCents > 0 ? budgetCents : null,
  };
}

export function parseRenovationRoomInput(input: { name?: string; category?: string; lengthM?: string; widthM?: string; heightM?: string }) {
  const parsed = renovationRoomInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  return {
    name: parsed.data.name,
    category: parsed.data.category || "Raum",
    lengthMm: parseMetersToMillimeters(parsed.data.lengthM),
    widthMm: parseMetersToMillimeters(parsed.data.widthM),
    heightMm: parseMetersToMillimeters(parsed.data.heightM),
  };
}

export function parseRenovationWorkPackageInput(input: { title?: string; description?: string; roomId?: string }) {
  const parsed = renovationWorkPackageInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  return {
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    roomId: emptyToNull(parsed.data.roomId),
  };
}

export function parseRenovationTaskInput(input: { title?: string; description?: string; status?: string; blockerNote?: string; roomId?: string; workPackageId?: string }) {
  const parsed = renovationTaskInputSchema.safeParse(input);
  if (!parsed.success) return invalid();

  return {
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    status: parsed.data.status ?? "OPEN",
    blockerNote: parsed.data.status === "BLOCKED" ? parsed.data.blockerNote ?? "" : "",
    roomId: emptyToNull(parsed.data.roomId),
    workPackageId: emptyToNull(parsed.data.workPackageId),
  };
}

export function parseRenovationTaskStatusInput(input: { taskId?: string; status?: string }) {
  const parsed = renovationTaskStatusInputSchema.safeParse(input);
  if (!parsed.success) return invalid();
  return parsed.data;
}

export function buildRenovationProgress(tasks: RenovationProgressTask[]) {
  const active = tasks.filter((task) => task.status !== "ARCHIVED");
  const done = active.filter((task) => task.status === "DONE").length;
  const blocked = active.filter((task) => task.status === "BLOCKED").length;
  const total = active.length;
  return {
    total,
    done,
    open: total - done - blocked,
    blocked,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    complete: total > 0 && done === total,
  };
}

export function groupRenovationTasksByStatus<T extends { status: RenovationTaskStatusValue | string }>(tasks: T[]) {
  const statuses: RenovationTaskStatusValue[] = ["OPEN", "PLANNED", "IN_PROGRESS", "BLOCKED", "DONE"];
  return statuses.map((status) => ({
    status,
    label: renovationTaskStatusLabel(status),
    tasks: tasks.filter((task) => task.status === status),
  }));
}

export function calculateRectangleRoomMetrics(input: RectangleRoomMetricInput) {
  const floorAreaM2 = round2(input.lengthM * input.widthM);
  const perimeterM = round2(2 * (input.lengthM + input.widthM));
  const grossWallAreaM2 = round2(perimeterM * input.heightM);
  const wallAreaM2 = round2(Math.max(0, grossWallAreaM2 - (input.openingAreaM2 ?? 0)));
  const coats = input.coats ?? 2;
  const paintCoverageM2PerLiter = input.paintCoverageM2PerLiter ?? 12;
  const flooringWastePercent = input.flooringWastePercent ?? 10;

  return {
    floorAreaM2,
    perimeterM,
    grossWallAreaM2,
    wallAreaM2,
    paintLiters: round1((wallAreaM2 * coats) / paintCoverageM2PerLiter),
    flooringWithWasteM2: round2(floorAreaM2 * (1 + flooringWastePercent / 100)),
    baseboardM: perimeterM,
  };
}

export function calculatePolygonAreaM2(points: RenovationPoint[]) {
  if (points.length < 3) return 0;
  const twiceArea = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  return round2(Math.abs(twiceArea) / 2);
}

export function calculatePolygonPerimeterM(points: RenovationPoint[]) {
  if (points.length < 2) return 0;
  const perimeter = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + Math.hypot(next.x - point.x, next.y - point.y);
  }, 0);
  return round2(perimeter);
}

type RoomMeasurements = {
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  floorPlan?: { pointsJson: string | null; markers?: Array<{ type: string; widthM: number | null }> } | null;
};

export function roomOutline(room: Pick<RoomMeasurements, "lengthMm" | "widthMm" | "floorPlan">) {
  if (!room.lengthMm || !room.widthMm) return null;
  return parsePoints(room.floorPlan?.pointsJson) ?? rectanglePoints(room.lengthMm / 1000, room.widthMm / 1000);
}

/** Flächen nach der tatsächlichen Raumform; Türen und Fenster werden von der Wand abgezogen. */
export function roomMetricsFromMillimeters(room: RoomMeasurements) {
  const outline = roomOutline(room);
  if (!outline || !room.lengthMm || !room.widthMm || !room.heightMm) return null;
  const heightM = room.heightMm / 1000;
  const metrics = calculateRectangleRoomMetrics({
    lengthM: room.lengthMm / 1000,
    widthM: room.widthMm / 1000,
    heightM,
    openingAreaM2: openingAreaM2(room.floorPlan?.markers ?? []),
  });
  // Die L-Form hat denselben Umfang wie das umschließende Rechteck, nur die Bodenfläche ist kleiner.
  const floorAreaM2 = calculatePolygonAreaM2(outline);
  return { ...metrics, floorAreaM2, flooringWithWasteM2: round2(floorAreaM2 * 1.1) };
}

const renovationDetailInclude = {
  rooms: { include: { floorPlan: { include: { markers: { orderBy: { createdAt: "asc" as const } } } } }, orderBy: { sortOrder: "asc" as const } },
  workPackages: { include: { room: true, tasks: { orderBy: { sortOrder: "asc" as const } } }, orderBy: { sortOrder: "asc" as const } },
  tasks: { include: { room: true, workPackage: true }, orderBy: [{ status: "asc" as const }, { sortOrder: "asc" as const }, { createdAt: "asc" as const }] },
};

export async function getRenovationProjects() {
  const context = await requireFamilyAdmin();
  if (!context.family.renovationModuleEnabled) redirect("/app/settings?renovation=disabled");

  const projects = await db.renovationProject.findMany({
    where: { familyId: context.family.id },
    include: renovationDetailInclude,
    orderBy: { createdAt: "desc" },
  });

  return { context, projects };
}

export async function getRenovationProjectDetail(renovationId: string) {
  const context = await requireFamilyAdmin();
  if (!context.family.renovationModuleEnabled) redirect("/app/settings?renovation=disabled");

  const project = await db.renovationProject.findFirst({
    where: { id: renovationId, familyId: context.family.id },
    include: renovationDetailInclude,
  });
  if (!project) redirect("/app/renovation?error=not-found");

  return { context, project };
}

export async function getRenovationRoomDetail(renovationId: string, roomId: string) {
  const { context, project } = await getRenovationProjectDetail(renovationId);
  const room = project.rooms.find((candidate) => candidate.id === roomId);
  if (!room) redirect(`/app/renovation/${renovationId}?error=room-not-found`);
  return { context, project, room };
}

export async function saveRenovationProject(formData: FormData, renovationId?: string) {
  const context = await requireFamilyAdmin();
  if (!context.family.renovationModuleEnabled) redirect("/app/settings?renovation=disabled");

  const parsed = parseRenovationProjectInput({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    budget: formData.get("budget")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect("/app/renovation?error=invalid-project");

  const data = { title: parsed.title, description: parsed.description || null, budgetCents: parsed.budgetCents };
  if (renovationId) {
    requireOneChanged(await db.renovationProject.updateMany({ where: { id: renovationId, familyId: context.family.id }, data }), "/app/renovation");
    return renovationId;
  }
  const project = await db.renovationProject.create({ data: { ...data, familyId: context.family.id, status: "ACTIVE", createdByUserId: context.user.id } });

  return project.id;
}

export async function createRenovationRoom(renovationId: string, formData: FormData) {
  const context = await requireFamilyAdmin();
  if (!context.family.renovationModuleEnabled) redirect("/app/settings?renovation=disabled");

  const project = await db.renovationProject.findFirst({ where: { id: renovationId, familyId: context.family.id }, select: { id: true } });
  if (!project) redirect("/app/renovation?error=not-found");

  const parsed = parseRenovationRoomInput({
    name: formData.get("name")?.toString(),
    category: formData.get("category")?.toString(),
    lengthM: formData.get("lengthM")?.toString(),
    widthM: formData.get("widthM")?.toString(),
    heightM: formData.get("heightM")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect(`/app/renovation/${renovationId}?error=invalid-room`);

  const sortOrder = await db.renovationRoom.count({ where: { renovationProjectId: project.id } });
  const room = await db.renovationRoom.create({
    data: {
      familyId: context.family.id,
      renovationProjectId: project.id,
      name: parsed.name,
      category: parsed.category,
      lengthMm: parsed.lengthMm,
      widthMm: parsed.widthMm,
      heightMm: parsed.heightMm,
      sortOrder: sortOrder * 10,
      floorPlan: { create: { shapeType: "RECTANGLE" } },
    },
  });

  return room.id;
}

async function ensureRenovationProjectForAdmin(renovationId: string) {
  const context = await requireFamilyAdmin();
  if (!context.family.renovationModuleEnabled) redirect("/app/settings?renovation=disabled");
  const project = await db.renovationProject.findFirst({
    where: { id: renovationId, familyId: context.family.id },
    include: { rooms: { select: { id: true } }, workPackages: { select: { id: true } } },
  });
  if (!project) redirect("/app/renovation?error=not-found");
  return { context, project };
}

export async function saveRenovationWorkPackage(renovationId: string, formData: FormData, workPackageId?: string) {
  const { context, project } = await ensureRenovationProjectForAdmin(renovationId);
  const parsed = parseRenovationWorkPackageInput({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    roomId: formData.get("roomId")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect(`/app/renovation/${renovationId}?error=invalid-work-package`);
  if (parsed.roomId && !project.rooms.some((room) => room.id === parsed.roomId)) redirect(`/app/renovation/${renovationId}?error=invalid-room`);

  const data = { roomId: parsed.roomId, title: parsed.title, description: parsed.description || null };
  if (workPackageId) {
    requireOneChanged(await db.renovationWorkPackage.updateMany({ where: { id: workPackageId, renovationProjectId: project.id }, data }), `/app/renovation/${renovationId}`);
    return;
  }
  const sortOrder = await db.renovationWorkPackage.count({ where: { renovationProjectId: project.id } });
  await db.renovationWorkPackage.create({ data: { ...data, familyId: context.family.id, renovationProjectId: project.id, sortOrder: sortOrder * 10, createdByUserId: context.user.id } });
}

/** Aufgaben des Pakets bleiben im Projekt, nur ohne Paket. */
export async function deleteRenovationWorkPackage(renovationId: string, workPackageId: string) {
  const { project } = await ensureRenovationProjectForAdmin(renovationId);
  await db.renovationWorkPackage.deleteMany({ where: { id: workPackageId, renovationProjectId: project.id } });
}

export async function saveRenovationTask(renovationId: string, formData: FormData, taskId?: string) {
  const { context, project } = await ensureRenovationProjectForAdmin(renovationId);
  const parsed = parseRenovationTaskInput({
    title: formData.get("title")?.toString(),
    description: formData.get("description")?.toString(),
    status: formData.get("status")?.toString(),
    blockerNote: formData.get("blockerNote")?.toString(),
    roomId: formData.get("roomId")?.toString(),
    workPackageId: formData.get("workPackageId")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect(`/app/renovation/${renovationId}?error=invalid-task`);
  if (parsed.roomId && !project.rooms.some((room) => room.id === parsed.roomId)) redirect(`/app/renovation/${renovationId}?error=invalid-room`);
  if (parsed.workPackageId && !project.workPackages.some((workPackage) => workPackage.id === parsed.workPackageId)) {
    redirect(`/app/renovation/${renovationId}?error=invalid-work-package`);
  }

  const data = {
    roomId: parsed.roomId,
    workPackageId: parsed.workPackageId,
    title: parsed.title,
    description: parsed.description || null,
    status: parsed.status,
    blockerNote: parsed.status === "BLOCKED" ? parsed.blockerNote || null : null,
  };
  if (taskId) {
    requireOneChanged(await db.renovationTask.updateMany({ where: { id: taskId, renovationProjectId: project.id }, data }), `/app/renovation/${renovationId}`);
    return;
  }
  const sortOrder = await db.renovationTask.count({ where: { renovationProjectId: project.id } });
  await db.renovationTask.create({ data: { ...data, familyId: context.family.id, renovationProjectId: project.id, sortOrder: sortOrder * 10, createdByUserId: context.user.id } });
}

export async function deleteRenovationTask(renovationId: string, taskId: string) {
  const { project } = await ensureRenovationProjectForAdmin(renovationId);
  await db.renovationTask.deleteMany({ where: { id: taskId, renovationProjectId: project.id } });
}

export async function updateRenovationTaskStatus(renovationId: string, formData: FormData) {
  const { context } = await ensureRenovationProjectForAdmin(renovationId);
  const parsed = parseRenovationTaskStatusInput({
    taskId: formData.get("taskId")?.toString(),
    status: formData.get("status")?.toString(),
  });
  if (isInvalidInput(parsed)) redirect(`/app/renovation/${renovationId}?error=invalid-task-status`);

  await db.renovationTask.updateMany({
    where: { id: parsed.taskId, renovationProjectId: renovationId, familyId: context.family.id },
    data: { status: parsed.status, blockerNote: parsed.status === "BLOCKED" ? undefined : null },
  });
}

async function requireRoomForAdmin(renovationId: string, roomId: string) {
  const { project } = await ensureRenovationProjectForAdmin(renovationId);
  const room = await db.renovationRoom.findFirst({ where: { id: roomId, renovationProjectId: project.id }, include: { floorPlan: { include: { markers: true } } } });
  if (!room) redirect(`/app/renovation/${renovationId}?error=not-found`);
  return room;
}

function parseMeters(value: FormDataEntryValue | null) {
  const mm = parseMetersToMillimeters(value?.toString());
  return mm === null ? null : mm / 1000;
}

export async function updateRenovationRoom(renovationId: string, roomId: string, formData: FormData) {
  const room = await requireRoomForAdmin(renovationId, roomId);
  const roomPath = `/app/renovation/${renovationId}/rooms/${roomId}`;
  const parsed = parseRenovationRoomInput({
    name: formData.get("name")?.toString(),
    category: formData.get("category")?.toString(),
    lengthM: formData.get("lengthM")?.toString(),
    widthM: formData.get("widthM")?.toString(),
    heightM: formData.get("heightM")?.toString(),
  });
  const status = z.enum(["OPEN", "PLANNED", "IN_PROGRESS", "BLOCKED", "DONE"]).safeParse(formData.get("status")?.toString());
  if (isInvalidInput(parsed) || !status.success) redirect(`${roomPath}?error=invalid-room`);

  const isLShape = formData.get("shapeType")?.toString() === "L_SHAPE";
  const points = isLShape && parsed.lengthMm && parsed.widthMm
    ? lShapePoints(parsed.lengthMm / 1000, parsed.widthMm / 1000, parseMeters(formData.get("cutLengthM")) ?? 0, parseMeters(formData.get("cutWidthM")) ?? 0)
    : null;
  if (isLShape && !points) redirect(`${roomPath}?error=invalid-l-shape`);

  const floorPlan = { shapeType: isLShape ? "L_SHAPE" as const : "RECTANGLE" as const, pointsJson: points ? JSON.stringify(points) : null };
  const outline = roomOutline({ lengthMm: parsed.lengthMm, widthMm: parsed.widthMm, floorPlan });
  await db.$transaction([
    db.renovationRoom.update({ where: { id: room.id }, data: { ...parsed, status: status.data, floorPlan: { upsert: { create: floorPlan, update: floorPlan } } } }),
    // Markierungen wandern mit, wenn sich die Wände verschieben.
    ...(outline ? (room.floorPlan?.markers ?? []).flatMap((marker) => {
      const wall = floorPlanWalls.find((candidate) => candidate === marker.wall);
      if (!wall || marker.type === "SLOPE_LINE") return [];
      const position = pointOnWall(outline, wall, (wall === "TOP" || wall === "BOTTOM" ? marker.xM : marker.yM) ?? 0);
      return [db.renovationFloorPlanMarker.update({ where: { id: marker.id }, data: { xM: position.x, yM: position.y } })];
    }) : []),
  ]);
}

export async function deleteRenovationRoom(renovationId: string, roomId: string) {
  const room = await requireRoomForAdmin(renovationId, roomId);
  await db.renovationRoom.delete({ where: { id: room.id } });
}

export async function createFloorPlanMarker(renovationId: string, roomId: string, formData: FormData) {
  const room = await requireRoomForAdmin(renovationId, roomId);
  const roomPath = `/app/renovation/${renovationId}/rooms/${roomId}`;
  const parsed = z.object({ type: z.enum(markerTypes), wall: z.enum(floorPlanWalls) }).safeParse({ type: formData.get("type"), wall: formData.get("wall") });
  const outline = roomOutline(room);
  if (!parsed.success || !outline) redirect(`${roomPath}?error=invalid-marker`);

  const { type, wall } = parsed.data;
  const widthM = parseMeters(formData.get("widthM"));
  if (["DOOR", "WINDOW", "SLOPE_LINE"].includes(type) && !widthM) redirect(`${roomPath}?error=invalid-marker`);
  const position = pointOnWall(outline, wall, parseMeters(formData.get("offsetM")) ?? 0);
  const plan = room.floorPlan ?? await db.renovationFloorPlan.create({ data: { roomId: room.id } });
  await db.renovationFloorPlanMarker.create({
    data: {
      floorPlanId: plan.id,
      type,
      wall,
      widthM,
      label: emptyToNull(formData.get("label")?.toString()) ?? markerTypeLabel(type),
      xM: type === "SLOPE_LINE" ? null : position.x,
      yM: type === "SLOPE_LINE" ? null : position.y,
    },
  });
}

export async function deleteFloorPlanMarker(renovationId: string, roomId: string, markerId: string) {
  const room = await requireRoomForAdmin(renovationId, roomId);
  await db.renovationFloorPlanMarker.deleteMany({ where: { id: markerId, floorPlan: { roomId: room.id } } });
}

export async function updateRenovationProjectStatus(renovationId: string, status: string) {
  const { project } = await ensureRenovationProjectForAdmin(renovationId);
  const parsed = z.enum(["ACTIVE", "PAUSED", "DONE", "ARCHIVED"]).safeParse(status);
  if (!parsed.success) redirect(`/app/renovation/${renovationId}?error=invalid`);
  await db.renovationProject.update({ where: { id: project.id }, data: { status: parsed.data } });
}
