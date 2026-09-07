/**
 * /api/auth/[action] — login | logout | session | password
 * Login is rate-limited (brute-force protection, §16).
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, destroyCurrentSession, getSessionUser, revokeAllSessions } from "@/lib/auth/session";
import { verifyPassword, hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { checkLoginRateLimit, recordAttempt, pruneAttempts } from "@/lib/auth/ratelimit";

export const dynamic = "force-dynamic";

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;

  if (action === "login") {
    const ip = clientIp(req);
    const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
    const email = (body.email ?? "").trim().toLowerCase();

    const limit = await checkLoginRateLimit(ip, email);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }

    const user = await db.user.findUnique({ where: { email } });
    const ok = user ? await verifyPassword(body.password ?? "", user.passwordHash) : false;
    await recordAttempt(ip, email, ok);
    void pruneAttempts().catch(() => null);

    if (!ok) return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });

    await createSession(user.id, { userAgent: req.headers.get("user-agent") ?? "", ip });
    return NextResponse.json({ ok: true, user: { email: user.email, role: user.role } });
  }

  if (action === "logout") {
    await destroyCurrentSession();
    return NextResponse.json({ ok: true });
  }

  if (action === "password") {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const body = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
    const record = await db.user.findUnique({ where: { id: user.id } });
    if (!record || !(await verifyPassword(body.current ?? "", record.passwordHash))) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 403 });
    }
    const strength = validatePasswordStrength(body.next ?? "");
    if (!strength.ok) return NextResponse.json({ error: strength.message }, { status: 400 });

    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(body.next!) } });
    await revokeAllSessions(user.id); // immediate revocation everywhere
    return NextResponse.json({ ok: true, note: "All sessions revoked. Log in again." });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 404 });
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action === "session") {
    const user = await getSessionUser();
    return NextResponse.json({ user });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 404 });
}
