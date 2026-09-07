/**
 * First-run setup (§16, §53): creates the initial admin.
 * Open ONLY while no user exists; the endpoint self-disables afterwards.
 * Initial credentials are NEVER baked into images.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasAnyUser } from "@/lib/auth/session";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { isCoreConfigured } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ needsSetup: !(await hasAnyUser()), coreConfigured: isCoreConfigured() });
}

export async function POST(req: NextRequest) {
  if (await hasAnyUser()) {
    return NextResponse.json({ error: "Setup already completed. Log in instead." }, { status: 409 });
  }

  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const strength = validatePasswordStrength(password);
  if (!strength.ok) return NextResponse.json({ error: strength.message }, { status: 400 });

  const user = await db.user.create({
    data: { email, passwordHash: await hashPassword(password), role: "admin" },
  });

  await db.systemEvent.create({
    data: { level: "INFO", service: "setup", event: "ADMIN_CREATED", message: `Initial admin created (${email}).` },
  });

  return NextResponse.json({ ok: true, userId: user.id });
}
