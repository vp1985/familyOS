"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createFloorPlanMarker,
  createRenovationProject,
  createRenovationRoom,
  createRenovationTask,
  createRenovationWorkPackage,
  deleteFloorPlanMarker,
  deleteRenovationRoom,
  updateRenovationProjectStatus,
  updateRenovationRoom,
  updateRenovationTaskStatus,
} from "@/lib/renovation";

export async function createRenovationProjectAction(formData: FormData) {
  const projectId = await createRenovationProject(formData);
  revalidatePath("/app");
  revalidatePath("/app/renovation");
  redirect(`/app/renovation/${projectId}`);
}

export async function createRenovationRoomAction(renovationId: string, formData: FormData) {
  const roomId = await createRenovationRoom(renovationId, formData);
  revalidatePath("/app/renovation");
  revalidatePath(`/app/renovation/${renovationId}`);
  redirect(`/app/renovation/${renovationId}/rooms/${roomId}`);
}

export async function createRenovationWorkPackageAction(renovationId: string, formData: FormData) {
  await createRenovationWorkPackage(renovationId, formData);
  revalidatePath("/app/renovation");
  revalidatePath(`/app/renovation/${renovationId}`);
  redirect(`/app/renovation/${renovationId}`);
}

export async function createRenovationTaskAction(renovationId: string, formData: FormData) {
  await createRenovationTask(renovationId, formData);
  revalidatePath("/app/renovation");
  revalidatePath(`/app/renovation/${renovationId}`);
  redirect(`/app/renovation/${renovationId}`);
}

export async function updateRenovationTaskStatusAction(renovationId: string, formData: FormData) {
  await updateRenovationTaskStatus(renovationId, formData);
  revalidatePath("/app/renovation");
  revalidatePath(`/app/renovation/${renovationId}`);
  redirect(`/app/renovation/${renovationId}`);
}

export async function updateRenovationProjectStatusAction(renovationId: string, status: string) {
  await updateRenovationProjectStatus(renovationId, status);
  revalidatePath("/app/renovation", "layout");
}

export async function updateRenovationRoomAction(renovationId: string, roomId: string, formData: FormData) {
  await updateRenovationRoom(renovationId, roomId, formData);
  revalidatePath("/app/renovation", "layout");
  redirect(`/app/renovation/${renovationId}/rooms/${roomId}`);
}

export async function deleteRenovationRoomAction(renovationId: string, roomId: string) {
  await deleteRenovationRoom(renovationId, roomId);
  revalidatePath("/app/renovation", "layout");
  redirect(`/app/renovation/${renovationId}`);
}

export async function createFloorPlanMarkerAction(renovationId: string, roomId: string, formData: FormData) {
  await createFloorPlanMarker(renovationId, roomId, formData);
  revalidatePath("/app/renovation", "layout");
  redirect(`/app/renovation/${renovationId}/rooms/${roomId}`);
}

export async function deleteFloorPlanMarkerAction(renovationId: string, roomId: string, markerId: string) {
  await deleteFloorPlanMarker(renovationId, roomId, markerId);
  revalidatePath("/app/renovation", "layout");
}
