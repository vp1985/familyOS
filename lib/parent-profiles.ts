import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { nextMemberColor } from "@/lib/member-colors";

/** Elternzugang und Familienprofil sind derselbe Mensch. Verbunden sind sie über `FamilyUser.familyMemberId`. */

/** Auswahl „Neues Profil“ im Formular. Leer heißt: kein Profil. */
export const NEW_PROFILE = "new";

/** Elternprofile, die noch zu keinem Zugang gehören. */
export const freeParentProfile = { role: "parent", archivedAt: null, userAccounts: { none: {} } } satisfies Prisma.FamilyMemberWhereInput;

export async function createParentProfile(tx: Prisma.TransactionClient, familyId: string, name: string) {
  const others = await tx.familyMember.findMany({ where: { familyId, archivedAt: null }, select: { color: true } });
  return tx.familyMember.create({ data: { familyId, name, role: "parent", icon: "👤", color: nextMemberColor(others.map(({ color }) => color)) }, select: { id: true, name: true } });
}

/** Liefert das gewählte freie Profil oder legt eins an. Gibt es den Namen schon frei, gilt dieses statt eines doppelten. */
export async function takeParentProfile(tx: Prisma.TransactionClient, familyId: string, choice: string, name: string) {
  const where = { familyId, ...freeParentProfile };
  const select = { id: true, name: true } as const;
  if (choice !== NEW_PROFILE) return tx.familyMember.findFirst({ where: { ...where, id: choice }, select });
  const same = await tx.familyMember.findMany({ where: { ...where, name: { equals: name.trim(), mode: "insensitive" } }, select });
  return same.length === 1 ? same[0] : createParentProfile(tx, familyId, name);
}

/** Verbindet den Zugang; der Name kommt danach aus dem Profil. `false`: Das Profil ist nicht frei oder gehört nicht zur Familie. */
export async function linkParentProfile(account: { id: string; familyId: string; userId: string; familyMemberId: string | null }, choice: string) {
  if (choice === account.familyMemberId) return true;
  return db.$transaction(async (tx) => {
    if (choice === "") {
      await tx.familyUser.update({ where: { id: account.id }, data: { familyMemberId: null } });
      return true;
    }
    const { name } = await tx.user.findUniqueOrThrow({ where: { id: account.userId }, select: { name: true } });
    const profile = await takeParentProfile(tx, account.familyId, choice, name);
    if (!profile) return false;
    await tx.familyUser.update({ where: { id: account.id }, data: { familyMemberId: profile.id } });
    await tx.user.update({ where: { id: account.userId }, data: { name: profile.name } });
    return true;
  });
}
