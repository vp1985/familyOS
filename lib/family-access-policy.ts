export type FamilyAccessRole = "owner" | "admin" | "viewer" | "child";

export type FamilyAdminOrChildScope = {
  childMemberId: string | null;
};

export function resolveFamilyAdminOrChildScope(
  role: FamilyAccessRole,
  familyMemberId: string | null,
): FamilyAdminOrChildScope {
  if (role === "owner" || role === "admin") {
    return { childMemberId: null };
  }

  if (role === "child") {
    if (!familyMemberId) {
      throw new Error("Kinderkonto ist keinem Familienprofil zugeordnet.");
    }
    return { childMemberId: familyMemberId };
  }

  throw new Error("Keine Berechtigung für diese Familienaktion.");
}

export function canAccessChildMember(
  scope: FamilyAdminOrChildScope,
  childMemberId: string,
): boolean {
  return scope.childMemberId === null || scope.childMemberId === childMemberId;
}

export function canAccessChecklist(
  scope: FamilyAdminOrChildScope,
  assignedFamilyMemberId: string | null,
  taskFamilyMemberId: string | null,
): boolean {
  return scope.childMemberId === null
    || assignedFamilyMemberId === scope.childMemberId
    || taskFamilyMemberId === scope.childMemberId;
}

export function isManagerRole(role: FamilyAccessRole): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Bereiche, die Betreuer und Kinder öffnen dürfen. Alles, was hier nicht steht, gehört den Eltern.
 * Die Navigation nutzt dieselbe Liste; die eigentliche Prüfung passiert zusätzlich in den Datenfunktionen.
 */
const AREAS_BY_ROLE: Record<"viewer" | "child", readonly string[]> = {
  viewer: ["/app", "/app/calendar", "/app/tasks", "/app/checklists", "/app/meals", "/app/shopping", "/app/timetable", "/app/rules", "/app/tools", "/app/account"],
  child: ["/app/kids", "/app/calendar", "/app/meals", "/app/shopping", "/app/timetable", "/app/training", "/app/rules", "/app/rewards", "/app/work-account", "/app/tools", "/app/notifications"],
};

export function canSeeArea(role: FamilyAccessRole, href: string): boolean {
  return role === "viewer" || role === "child" ? AREAS_BY_ROLE[role].includes(href) : true;
}

export function homePathForRole(role: FamilyAccessRole): string {
  return role === "child" ? "/app/kids" : "/app";
}

/** Betreuer dürfen abhaken, aber nie Geld auslösen: Dann bleibt die Aufgabe zur Bestätigung bei den Eltern. */
export function mayAutoConfirmTask(role: FamilyAccessRole, task: { requiresConfirmation: boolean; hasMoneyReward: boolean }): boolean {
  if (task.requiresConfirmation) return false;
  return role !== "viewer" || !task.hasMoneyReward;
}

/** Alle dürfen eintragen und abhaken. Ändern und löschen dürfen Eltern alles, andere nur Eigenes. */
export function canEditShoppingItem(role: FamilyAccessRole, userId: string, createdByUserId: string): boolean {
  return isManagerRole(role) || userId === createdByUserId;
}

/** Gerichte bewerten: Kinder nur für sich, Eltern auch für andere, weil nicht jedes Kind einen Zugang hat. Betreuung gar nicht. */
export function canRateForMember(role: FamilyAccessRole, ownMemberId: string | null, memberId: string): boolean {
  return isManagerRole(role) || (role === "child" && ownMemberId === memberId);
}

/** Eltern-Zugänge verwaltet nur, wer die Familie angelegt hat; Betreuer-Zugänge verwalten alle Eltern. */
export function canManageAccountRole(actor: FamilyAccessRole, target: FamilyAccessRole): boolean {
  if (actor === "owner") return target !== "owner";
  if (actor === "admin") return target === "viewer" || target === "child";
  return false;
}
