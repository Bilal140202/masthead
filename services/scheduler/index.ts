/**
 * SCHEDULER SERVICE (§15, §39) — survives restart, crash, deployment and
 * provider outages because ALL authoritative state lives in PostgreSQL.
 * In-memory timers only TRIGGER work; they never hold state.
 *
 * Loop (every tick):
 *   1. due schedules  → outbox rows + publish jobs (idempotent via unique keys)
 *   2. retryable outbox failures with nextRetryAt ≤ now → re-enqueue
 *   3. hourly analytics tick
 *   4. weekly strategy report
 */
import { getConfig } from "@/lib/config";
import { createLogger } from "@/lib/logger";
import { db } from "@/lib/db";
import { enqueue, closeRedis, pingRedis } from "@/lib/queue/jobs";
import { getKillSwitch } from "@/lib/core/kill-switch";
import { createOutboxForVersion } from "@/lib/pipelines/publish";
import { systemEvent } from "@/lib/pipelines/shared";

const log = createLogger("scheduler");
const cfg = getConfig();

const TICK_MS = 30_000;
const ANALYTICS_EVERY_TICKS = 120; // ~1h at 30s ticks
const WEEKLY_MS = 7 * 24 * 3_600_000;

let lastWeekly = 0;
let tickCount = 0;

async function tick(): Promise<void> {
  if (!(await pingRedis())) {
    log.warn("scheduler.redis_down", { event: "redis_down" });
    await systemEvent("WARN", "scheduler", "REDIS_DOWN", "Scheduler tick skipped: queue unreachable.");
    return;
  }

  // ── 1. Due schedules → outbox + publish ───────────────────────────────────
  const due = await db.schedule.findMany({
    where: { status: "ACTIVE", scheduledFor: { lte: new Date() } },
    include: { post: true },
    take: 20,
  });

  for (const schedule of due) {
    const kill = await getKillSwitch();
    if (!kill.enabled) {
      await systemEvent("WARN", "scheduler", "PUBLISH_BLOCKED", `Schedule ${schedule.id} due but kill switch is off. Left ACTIVE.`);
      continue;
    }
    if (schedule.post.currentVersionId !== schedule.versionId) {
      await db.schedule.update({ where: { id: schedule.id }, data: { status: "CANCELLED" } });
      await systemEvent("ALERT", "scheduler", "STALE_SCHEDULE", `Schedule ${schedule.id}: version no longer current. Cancelled.`);
      continue;
    }

    // Create outbox rows idempotently, then enqueue publish jobs.
    const outboxIds = await createOutboxForVersion(
      schedule.postId,
      schedule.versionId,
      [schedule.platform],
      schedule.scheduledFor,
    );
    await db.schedule.update({ where: { id: schedule.id }, data: { status: "FIRED" } });

    for (const outboxId of outboxIds) {
      await enqueue("publish", { outboxId }, {
        dedupeKey: `publish:${outboxId}`,
        maxAttempts: cfg.limits.maxOutboxAttempts,
      });
    }
  }

  // ── 2. Retryable publish failures (bounded, with nextRetryAt) ─────────────
  const retries = await db.publicationOutbox.findMany({
    where: { status: "FAILED", nextRetryAt: { lte: new Date() } },
    take: 20,
  });
  for (const outbox of retries) {
    if (outbox.attempts >= outbox.maxAttempts) {
      await db.publicationOutbox.update({ where: { id: outbox.id }, data: { nextRetryAt: null } });
      continue;
    }
    await enqueue("publish", { outboxId: outbox.id }, {
      dedupeKey: `publish:${outbox.id}:${outbox.attempts}`,
      maxAttempts: cfg.limits.maxOutboxAttempts,
    });
  }

  // ── 3. Analytics tick ─────────────────────────────────────────────────────
  if (tickCount % ANALYTICS_EVERY_TICKS === 0) {
    await enqueue("analytics", { at: new Date().toISOString() }, {
      dedupeKey: `analytics:${Math.floor(Date.now() / 3_600_000)}`,
    }).catch(() => null);
  }

  // ── 4. Weekly strategy report ─────────────────────────────────────────────
  if (Date.now() - lastWeekly > WEEKLY_MS) {
    lastWeekly = Date.now();
    const latest = await db.strategyReport.findFirst({ orderBy: { createdAt: "desc" } });
    const stale = !latest || Date.now() - latest.createdAt.getTime() > WEEKLY_MS;
    if (stale) {
      await enqueue("analytics", { weekly: true }, {
        dedupeKey: `weekly:${Math.floor(Date.now() / WEEKLY_MS)}`,
      }).catch(() => null);
    }
  }
}

async function main() {
  log.info("scheduler.start", { event: "startup", tickMs: TICK_MS, timezone: cfg.timezone });

  const loop = setInterval(() => {
    tick()
      .catch((err) => log.error("scheduler.tick_error", { event: "tick_error", error: err instanceof Error ? err.message : String(err) }))
      .finally(() => { tickCount++; });
  }, TICK_MS);

  const shutdown = async (signal: string) => {
    clearInterval(loop);
    log.info("scheduler.shutdown", { event: "shutdown", signal });
    await db.$disconnect();
    await closeRedis();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  log.error("scheduler.fatal", { event: "fatal", error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
