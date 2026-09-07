/**
 * Session management: HttpOnly cookie + DB-backed revocable sessions.
 */
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { generateSessionToken, hashToken } from "./password";

export const SESSION_COOKIE = "masthead_session";

export interface SessionUser {
  id: string;
  email: string;
  role: string;
}

export async function createSession(
  userId: string,
  meta: { userAgent?: string; ip?: string } = {},
): Promise<string> {
  const cfg = getConfig();
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + cfg.sessionTtlMs);

  await db.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      userAgent: (meta.userAgent ?? "").slice(0, 300),
      ip: (meta.ip ?? "").slice(0, 64),
    },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.env === "production",
    expires: expiresAt,
    path: "/",
  });
  return token;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.revokedAt || session.expiresAt < new Date()) return null;

  return { id: session.user.id, email: session.user.email, role: session.user.role };
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  store.delete(SESSION_COOKIE);
}

/** §16: session revocation + password change must kill other sessions. */
export async function revokeAllSessions(userId: string, exceptTokenHash?: string): Promise<void> {
  await db.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptTokenHash ? { tokenHash: { not: exceptTokenHash } } : {}) },
    data: { revokedAt: new Date() },
  });
}

export async function hasAnyUser(): Promise<boolean> {
  return (await db.user.count()) > 0;
}
