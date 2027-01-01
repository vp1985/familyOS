import type { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import type { requireFamilyAdmin } from "@/lib/family-context";
import { requireOneChanged } from "@/lib/owned-record";

/**
 * Jeder Mensch steht nur einmal da: Familienmitglieder als Profil, alle anderen als Kontakt unter „Beziehungen“.
 * Vorlieben und Geschenklisten eines Mitglieds hängen an einem Kontakt mit `familyMemberId`, der bei Bedarf entsteht.
 */
export const outsideFamily = { familyMemberId: null } satisfies Prisma.RelationshipContactWhereInput;

/** Ohne Kontakte von archivierten Familienmitgliedern. */
export const activeContact = { OR: [outsideFamily, { familyMember: { archivedAt: null } }] } satisfies Prisma.RelationshipContactWhereInput;

type Context = Pick<Awaited<ReturnType<typeof requireFamilyAdmin>>, "family" | "user">;

const MEMBER_PREFIX = "member:";
/** Verweist auf ein Familienmitglied, für das es vielleicht noch keinen Kontakt gibt. */
export const memberContactRef = (memberId: string) => `${MEMBER_PREFIX}${memberId}`;

const nameSchema = z.string().transform((name) => name.trim().replace(/\s+/g, " ")).pipe(z.string().min(2).max(80));

export function parsePersonName(name: unknown) {
  return nameSchema.safeParse(name).data ?? null;
}

/** Zwei gleiche Namen wären in jeder Auswahl nicht zu unterscheiden. */
export async function requireNewName(familyId: string, name: string, path: string, exceptContactId?: string) {
  const same = { equals: name, mode: "insensitive" } as const;
  const [members, contacts] = await Promise.all([
    db.familyMember.count({ where: { familyId, archivedAt: null, name: same } }),
    db.relationshipContact.count({ where: { familyId, ...outsideFamily, name: same, id: { not: exceptContactId } } }),
  ]);
  if (members + contacts > 0) redirect(`${path}?error=person-exists`);
}

/** Ergänzt die gewählte Person oder legt sie neu an, für Auswahl mit `PersonPicker`. */
export async function saveToPerson(context: Context, formData: FormData, data: { playsChess: true } | { birthDay: number; birthMonth: number; birthYear: number | null }, path: string) {
  const familyId = context.family.id;
  const contactId = formData.get("contactId")?.toString();
  if (contactId) {
    requireOneChanged(await db.relationshipContact.updateMany({ where: { id: contactId, familyId, ...outsideFamily }, data }), path);
    return;
  }
  const name = parsePersonName(formData.get("name"));
  if (!name) redirect(`${path}?error=invalid-name`);
  await requireNewName(familyId, name, path);
  await db.relationshipContact.create({ data: { ...data, name, familyId, relationshipType: "OTHER", createdByUserId: context.user.id } });
}

/** Liefert den Kontakt der eigenen Familie und legt ihn für ein Familienmitglied beim ersten Mal an. */
export async function resolveContact(context: Context, ref: string) {
  const familyId = context.family.id;
  if (!ref.startsWith(MEMBER_PREFIX)) return db.relationshipContact.findFirst({ where: { id: ref, familyId } });
  const member = await db.familyMember.findFirst({ where: { id: ref.slice(MEMBER_PREFIX.length), familyId, archivedAt: null }, select: { id: true, name: true } });
  if (!member) return null;
  return db.relationshipContact.upsert({
    where: { familyMemberId: member.id },
    create: { familyId, familyMemberId: member.id, name: member.name, relationshipType: "FAMILY", createdByUserId: context.user.id },
    update: {},
  });
}

/** Ein doppelt angelegter Kontakt geht im Profil mit demselben Namen auf. Vorlieben, Listen und Einladungen bleiben. */
export async function mergeContactIntoMember(context: Context, contactId: string, path: string) {
  const familyId = context.family.id;
  const contact = await db.relationshipContact.findFirst({ where: { id: contactId, familyId, ...outsideFamily } });
  const members = contact ? await db.familyMember.findMany({ where: { familyId, archivedAt: null, name: { equals: contact.name.trim(), mode: "insensitive" } }, include: { ownContact: { select: { id: true, notes: true } } } }) : [];
  if (!contact || members.length !== 1) redirect(`${path}?error=not-found`);
  const [member] = members;
  const { birthDay, birthMonth, birthYear } = contact;

  await db.$transaction(async (tx) => {
    if (!member.birthday && birthDay && birthMonth && birthYear) {
      await tx.familyMember.update({ where: { id: member.id }, data: { birthday: new Date(Date.UTC(birthYear, birthMonth - 1, birthDay)) } });
    }
    const own = member.ownContact;
    if (own) {
      const owned = { where: { contactId: own.id }, data: { contactId: contact.id } };
      await tx.relationshipPreference.updateMany(owned);
      await tx.relationshipGiftList.updateMany(owned);
      await tx.relationshipContact.delete({ where: { id: own.id } });
    }
    await tx.relationshipContact.update({
      where: { id: contact.id },
      data: {
        familyMemberId: member.id, name: member.name, relationshipType: "FAMILY", relatedFamilyMemberId: null, playsChess: false,
        birthDay: null, birthMonth: null, birthYear: null, notes: [contact.notes, own?.notes].filter(Boolean).join("\n") || null,
      },
    });
  });
}

/** Ein Mensch, ein Name: Profil, Kontakt und Zugang werden zusammen umbenannt. */
export const renameMember = (memberId: string, name: string): Prisma.PrismaPromise<unknown>[] => [
  db.familyMember.update({ where: { id: memberId }, data: { name } }),
  db.relationshipContact.updateMany({ where: { familyMemberId: memberId }, data: { name } }),
  db.user.updateMany({ where: { familyUsers: { some: { familyMemberId: memberId } } }, data: { name } }),
];

/** Springt unter „Beziehungen“ zur Karte mit Vorlieben und Geschenklisten, für Mitglieder wie für Kontakte. */
export const personAnchor = (id: string) => `person-${id}`;
export const personPath = (id: string) => `/app/relationships#${personAnchor(id)}`;
