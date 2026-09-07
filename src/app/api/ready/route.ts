/**
 * GET /api/ready (§46) — readiness: database + queue reachability.
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pingRedis } from "@/lib/queue/jobs";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, boolean> = {};

  try {
    await db.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch {
    checks.database = false;
  }
  checks.queue = await pingRedis().catch(() => false);

  const ready = Object.values(checks).every(Boolean);
  return NextResponse.json({ ready, checks }, { status: ready ? 200 : 503 });
}
