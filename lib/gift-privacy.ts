import type { Prisma } from "@prisma/client";

/**
 * Wer beschenkt wird, sieht weder Geschenklisten noch Geschenkideen für sich selbst.
 * Erkannt wird die Person über das Profil am Zugang. Alle Abfragen zu Geschenken laufen über diese Filter,
 * und nirgends steht, dass etwas verborgen ist: Auch das würde die Überraschung verraten.
 */
type Viewer = { familyMemberId: string | null };

/** Mit OR, weil SQL bei „ungleich“ alle Kontakte ohne Profil weglassen würde. */
const notOwnContact = (familyMemberId: string) => ({ OR: [{ familyMemberId: null }, { familyMemberId: { not: familyMemberId } }] }) satisfies Prisma.RelationshipContactWhereInput;

export const giftListsFor = ({ familyMemberId }: Viewer): Prisma.RelationshipGiftListWhereInput =>
  familyMemberId ? { contact: notOwnContact(familyMemberId) } : {};

export const preferencesFor = ({ familyMemberId }: Viewer): Prisma.RelationshipPreferenceWhereInput =>
  familyMemberId ? { OR: [{ category: { not: "GIFT_IDEA" } }, { contact: notOwnContact(familyMemberId) }] } : {};

export const isOwnContact = ({ familyMemberId }: Viewer, contact: { familyMemberId: string | null }) =>
  familyMemberId !== null && contact.familyMemberId === familyMemberId;
