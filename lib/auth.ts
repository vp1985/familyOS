import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { homePathForRole } from "@/lib/family-access-policy";
import { createParentProfile } from "@/lib/parent-profiles";
import { clearLoginAttempts, isLoginBlocked, recordFailedLogin } from "@/lib/login-throttle";
import { createSessionToken, hashPassword, hashSessionToken, normalizeEmail, verifyPassword } from "@/lib/auth-utils";

export const SESSION_COOKIE_NAME = "familyos_session";
const SESSION_DAYS = 30;

const registerSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  familyName: z.string().trim().min(2),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function sessionExpiresAt() {
  const date = new Date();
  date.setDate(date.getDate() + SESSION_DAYS);
  return date;
}

async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function createSession(userId: string) {
  const token = createSessionToken();
  const expiresAt = sessionExpiresAt();

  await db.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });

  await setSessionCookie(token, expiresAt);
}

/** Die laufende Anmeldung dieses Geräts, z. B. um Benachrichtigungen daran zu binden. */
export async function getCurrentSessionId(userId: string) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await db.session.findFirst({ where: { tokenHash: hashSessionToken(token), userId, expiresAt: { gt: new Date() } }, select: { id: true } });
  return session?.id ?? null;
}

export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const session = await db.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: {
        include: {
          familyUsers: {
            // Ein gesperrter Zugang verliert sofort alle Rechte, auch bei laufender Sitzung.
            where: { childAccountEnabled: true },
            include: { family: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    if (session) {
      await db.session.delete({ where: { id: session.id } }).catch(() => null);
    }
    // Seiten dürfen beim Rendern keine Cookies ändern; das alte Cookie ist ohne Sitzung wertlos.
    return null;
  }

  await db.session.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });

  return session.user;
}

export async function requireCurrentUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function registerAction(formData: FormData) {
  "use server";

  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    familyName: formData.get("familyName"),
  });

  if (!parsed.success) {
    redirect("/register?error=invalid");
  }

  const email = normalizeEmail(parsed.data.email);
  const existingUser = await db.user.findUnique({ where: { email } });

  if (existingUser) {
    redirect("/register?error=email-exists");
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await db.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name: parsed.data.name.trim(),
        email,
        passwordHash,
      },
    });

    const family = await tx.family.create({
      data: { name: parsed.data.familyName.trim() },
    });

    const profile = await createParentProfile(tx, family.id, createdUser.name);

    await tx.familyUser.create({
      data: {
        familyMemberId: profile.id,
        userId: createdUser.id,
        familyId: family.id,
        role: "owner",
      },
    });

    return createdUser;
  });

  await createSession(user.id);
  redirect("/app");
}

export async function loginAction(formData: FormData) {
  "use server";

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    redirect("/login?error=invalid");
  }

  const email = normalizeEmail(parsed.data.email);
  if (isLoginBlocked(email)) redirect("/login?error=too-many");

  const user = await db.user.findUnique({
    where: { email },
    include: { familyUsers: { where: { childAccountEnabled: true }, orderBy: { createdAt: "asc" }, take: 1 } },
  });
  const link = user?.familyUsers[0];

  // Kinder melden sich ausschließlich über den Kinder-Login an.
  if (!user || !link || link.role === "child" || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    recordFailedLogin(email);
    redirect("/login?error=invalid");
  }

  clearLoginAttempts(email);
  await createSession(user.id);
  redirect(homePathForRole(link.role));
}

/** Meldet nur dieses Gerät ab. */
export async function endCurrentSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await db.session.delete({ where: { tokenHash: hashSessionToken(token) } }).catch(() => null);
  }
  await clearSessionCookie();
}

export async function logoutAction() {
  "use server";

  await endCurrentSession();
  redirect("/login");
}
