import { randomInt } from "node:crypto";
import { hashPassword, normalizeEmail } from "@/lib/auth-utils";
import { db } from "@/lib/db";

// Ohne Zeichen, die sich beim Abtippen verwechseln lassen.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generatePassword(): string {
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")).join("-");
}

/**
 * Nur für den Befehl auf dem Server (scripts/reset-password.ts), nie aus der Oberfläche aufrufen: Es gibt hier keine Rechteprüfung.
 * Kinderzugänge bleiben außen vor, deren Passwort ändern Eltern unter „Familie“.
 */
export async function resetAdultPassword(email: string) {
  const user = await db.user.findUnique({ where: { email: normalizeEmail(email) }, include: { familyUsers: true } });
  const adultLinks = user?.familyUsers.filter((link) => link.role !== "child") ?? [];
  if (!user || adultLinks.length === 0) return null;

  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: user.id } }),
  ]);
  return { name: user.name, email: user.email, password, locked: adultLinks.every((link) => !link.childAccountEnabled) };
}

export function listAdultAccounts() {
  return db.user.findMany({
    where: { familyUsers: { some: { role: { not: "child" } } } },
    select: { name: true, email: true },
    orderBy: { createdAt: "asc" },
  });
}
