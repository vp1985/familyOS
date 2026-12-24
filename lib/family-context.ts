import { redirect } from "next/navigation";
import type { FamilyUserRole } from "@prisma/client";
import { requireCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { FamilyActor } from "@/lib/task-time-store";
import { isManagerRole, resolveFamilyAdminOrChildScope } from "@/lib/family-access-policy";

export async function requireFamilyContext() {
  const user = await requireCurrentUser();
  const familyUser = user.familyUsers[0];

  if (!familyUser) {
    redirect("/login?error=no-family");
  }

  if (familyUser.role === "child") {
    const member = familyUser.familyMemberId
      ? await db.familyMember.findFirst({
        where: { id: familyUser.familyMemberId, familyId: familyUser.familyId, archivedAt: null },
        select: { id: true },
      })
      : null;
    if (!member || !familyUser.childAccountEnabled) redirect("/login");
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    family: familyUser.family,
    role: familyUser.role,
    familyUserId: familyUser.id,
    familyMemberId: familyUser.familyMemberId,
  };
}

export async function requireFamilyRole(allowedRoles: FamilyUserRole[]) {
  const context = await requireFamilyContext();

  if (!allowedRoles.includes(context.role)) {
    redirect("/app/no-access");
  }

  return context;
}

export async function requireFamilyAdmin() {
  return requireFamilyRole(["owner", "admin"]);
}

export async function requireChildContext() {
  const context = await requireFamilyRole(["child"]);

  if (!context.familyMemberId) {
    throw new Error("Kinderkonto ist keinem Familienprofil zugeordnet.");
  }

  return { ...context, childMemberId: context.familyMemberId };
}

export async function requireFamilyAdminOrChild() {
  const context = await requireFamilyRole(["owner", "admin", "child"]);
  return { ...context, ...resolveFamilyAdminOrChildScope(context.role, context.familyMemberId) };
}

/**
 * Gemeinsamer Alltag (Kalender, Essen, Regeln, Listen, Aufgaben). Wer nicht `canManage` hat, darf nur lesen;
 * `childMemberId` ist bei Kindern gesetzt und begrenzt persönliche Daten auf das eigene Profil.
 */
export async function requireEverydayContext(allowedRoles: FamilyUserRole[] = ["owner", "admin", "viewer", "child"]) {
  const context = await requireFamilyRole(allowedRoles);
  return {
    ...context,
    canManage: isManagerRole(context.role),
    childMemberId: context.role === "child" ? resolveFamilyAdminOrChildScope(context.role, context.familyMemberId).childMemberId : null,
  };
}

/** Handelnde Person für Zeiten und Arbeitskonto; Kinder sind auf ihr Profil festgelegt. */
export async function requireFamilyActor(): Promise<FamilyActor> {
  const context = await requireFamilyAdminOrChild();
  return { familyId: context.family.id, userId: context.user.id, role: context.role, childMemberId: context.childMemberId };
}
