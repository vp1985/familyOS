import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, normalizeEmail, verifyPassword } from "@/lib/auth-utils";
import { createSession } from "@/lib/auth";
import { canManageAccountRole } from "@/lib/family-access-policy";
import { requireFamilyAdmin, requireFamilyRole } from "@/lib/family-context";

const accountInputSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(8),
  role: z.enum(["admin", "viewer"]),
});

export function parseFamilyAccountInput(input: { name?: string; email?: string; password?: string; role?: string }) {
  const parsed = accountInputSchema.safeParse(input);
  return parsed.success ? { ...parsed.data, email: normalizeEmail(parsed.data.email) } : { success: false as const };
}

export function accountRoleLabel(role: string) {
  if (role === "owner") return "Elternteil (Familie angelegt)";
  if (role === "admin") return "Elternteil";
  if (role === "viewer") return "Betreuung";
  return "Kind";
}

export async function getFamilyAccounts() {
  const context = await requireFamilyAdmin();
  const accounts = await db.familyUser.findMany({
    where: { familyId: context.family.id, role: { not: "child" } },
    select: { id: true, role: true, childAccountEnabled: true, user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  return accounts.map((account) => ({
    id: account.id,
    role: account.role,
    enabled: account.childAccountEnabled,
    name: account.user.name,
    email: account.user.email,
    isSelf: account.user.id === context.user.id,
    canManage: account.user.id !== context.user.id && canManageAccountRole(context.role, account.role),
  }));
}

export async function createFamilyAccountAction(formData: FormData) {
  "use server";

  const context = await requireFamilyAdmin();
  const parsed = parseFamilyAccountInput({
    name: formData.get("accountName")?.toString(),
    email: formData.get("accountEmail")?.toString(),
    password: formData.get("accountPassword")?.toString(),
    role: formData.get("accountRole")?.toString(),
  });
  if ("success" in parsed) redirect("/app/family?error=invalid-account");
  if (!canManageAccountRole(context.role, parsed.role)) redirect("/app/no-access");

  const existing = await db.user.findUnique({ where: { email: parsed.email }, select: { id: true } });
  if (existing) redirect("/app/family?error=email-exists");

  const passwordHash = await hashPassword(parsed.password);
  await db.user.create({
    data: {
      name: parsed.name,
      email: parsed.email,
      passwordHash,
      familyUsers: { create: { familyId: context.family.id, role: parsed.role } },
    },
  });

  revalidatePath("/app/family");
  redirect("/app/family?saved=account");
}

async function requireManageableAccount(formData: FormData) {
  const context = await requireFamilyAdmin();
  const account = await db.familyUser.findFirst({
    where: { id: formData.get("accountId")?.toString() ?? "", familyId: context.family.id },
  });
  if (!account) redirect("/app/family?error=invalid-account");
  if (account.userId === context.user.id || !canManageAccountRole(context.role, account.role)) redirect("/app/no-access");
  return account;
}

export async function setFamilyAccountEnabledAction(formData: FormData) {
  "use server";

  const account = await requireManageableAccount(formData);
  const enabled = formData.get("enabled")?.toString() === "true";
  await db.$transaction([
    db.familyUser.update({ where: { id: account.id }, data: { childAccountEnabled: enabled } }),
    ...(enabled ? [] : [db.session.deleteMany({ where: { userId: account.userId } })]),
  ]);
  revalidatePath("/app/family");
  redirect("/app/family?saved=account");
}

export async function resetFamilyAccountPasswordAction(formData: FormData) {
  "use server";

  const account = await requireManageableAccount(formData);
  const password = formData.get("newPassword")?.toString() ?? "";
  if (password.length < 8) redirect("/app/family?error=invalid-account");
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id: account.userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: account.userId } }),
  ]);
  revalidatePath("/app/family");
  redirect("/app/family?saved=account");
}

export async function updateOwnAccountAction(formData: FormData) {
  "use server";

  const context = await requireFamilyRole(["owner", "admin", "viewer"]);
  const name = formData.get("name")?.toString().trim() ?? "";
  const newPassword = formData.get("newPassword")?.toString() ?? "";
  if (name.length < 2 || (newPassword && newPassword.length < 8)) redirect("/app/account?error=invalid");

  if (!newPassword) {
    await db.user.update({ where: { id: context.user.id }, data: { name } });
  } else {
    const user = await db.user.findUniqueOrThrow({ where: { id: context.user.id } });
    if (!await verifyPassword(formData.get("currentPassword")?.toString() ?? "", user.passwordHash)) redirect("/app/account?error=wrong-password");
    const passwordHash = await hashPassword(newPassword);
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { name, passwordHash } }),
      db.session.deleteMany({ where: { userId: user.id } }),
    ]);
    await createSession(user.id);
  }
  revalidatePath("/app");
  redirect("/app/account?saved=1");
}
