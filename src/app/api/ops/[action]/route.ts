/**
 * POST /api/ops/[action] — operational commands (§55):
 *   trigger-research     — enqueue a research → generation run
 *   test-integration     — probe NVIDIA NIM / Buffer / Discord (no secrets returned)
 *   kill-switch          — read/set PUBLISHING_ENABLED (§42)
 *   statuses             — pipeline + system status snapshot
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/auth/guard";
import { triggerResearchRun } from "@/lib/pipelines/research";
import { probeNim } from "@/lib/integrations/nvidia/client";
import { BufferPublisher } from "@/lib/integrations/buffer/adapter";
import { notify } from "@/lib/integrations/discord/notifier";
import { getKillSwitch, setKillSwitch } from "@/lib/core/kill-switch";
import { pingRedis } from "@/lib/queue/jobs";
import { getConfig } from "@/lib/config";
import { fromJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;
  const { action } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  try {
    switch (action) {
      case "trigger-research": {
        const jobId = await triggerResearchRun();
        return NextResponse.json({ ok: true, jobId, note: "Research run queued. The pipeline stops at WAITING_APPROVAL for your review." });
      }

      case "test-integration": {
        const target = String(body.target ?? "");
        if (target === "nvidia") return NextResponse.json(await probeNim());
        if (target === "buffer") return NextResponse.json(await new BufferPublisher().probe());
        if (target === "discord") {
          await notify("SYSTEM_ALERT", { title: "Integration test", description: "If you can read this, Discord notifications work.", level: "info" });
          return NextResponse.json({ ok: true, detail: "Test notification sent (fire-and-forget)." });
        }
        return NextResponse.json({ ok: false, detail: "Unknown target. Use: nvidia | buffer | discord" }, { status: 400 });
      }

      case "kill-switch": {
        if (typeof body.enabled === "boolean") {
          await setKillSwitch(body.enabled);
          await db.systemEvent.create({
            data: {
              level: "ALERT", service: "ops", event: body.enabled ? "PUBLISHING_ENABLED" : "PUBLISHING_DISABLED",
              message: `Publishing ${body.enabled ? "enabled" : "disabled"} via settings.`,
              contextJson: JSON.stringify({ by: auth.email }),
            },
          });
        }
        return NextResponse.json({ ok: true, ...(await getKillSwitch()) });
      }

      case "statuses": {
        const cfg = getConfig();
        const [waiting, delayed, active, completed, failed] = await Promise.all([
          db.job.count({ where: { status: "QUEUED" } }),
          db.job.count({ where: { status: "RETRYING" } }),
          db.job.count({ where: { status: "RUNNING" } }),
          db.job.count({ where: { status: "COMPLETED" } }),
          db.job.count({ where: { status: "FAILED" } }),
        ]);
        const recentEvents = await db.systemEvent.findMany({ orderBy: { createdAt: "desc" }, take: 15 });
        return NextResponse.json({
          ok: true,
          queue: { reachable: await pingRedis(), waiting, delayed, active, completed, failed },
          killSwitch: await getKillSwitch(),
          publishingEnabledEnv: cfg.publishingEnabledEnv,
          events: recentEvents.map((e) => ({
            id: e.id, level: e.level, service: e.service, event: e.event,
            message: e.message, at: e.createdAt,
            context: fromJson<Record<string, unknown>>(e.contextJson, {}),
          })),
        });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 404 });
    }
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Operation failed." },
      { status: 500 },
    );
  }
}
