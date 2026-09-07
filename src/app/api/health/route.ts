/**
 * GET /api/health (§46) — liveness + configuration status. No secrets.
 */
import { NextResponse } from "next/server";
import { getCapabilityReport, getConfig } from "@/lib/config";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getConfig();
  let database = "down";
  try {
    await db.$queryRaw`SELECT 1`;
    database = "up";
  } catch {
    database = "down";
  }

  const capabilities = getCapabilityReport();
  capabilities.database.status = database === "up" ? "ok" : "missing";

  return NextResponse.json({
    status: "ok",
    app: cfg.appName,
    version: cfg.appVersion,
    env: cfg.env,
    time: new Date().toISOString(),
    database,
    providers: capabilities,
    publishingEnabled: cfg.publishingEnabledEnv,
  });
}
