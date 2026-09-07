/**
 * QUEUE (§21, §22) — BullMQ on Redis/Valkey.
 * Job types, enqueue with queue-size protection, DB mirroring for observability.
 */
import { Queue, Worker, type Processor } from "bullmq";
import IORedis, { type Redis } from "ioredis";
import { getConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { toJson } from "@/lib/json";

export const JOB_TYPES = [
  "research",
  "generate",
  "critic",
  "iterate",
  "analytics",
  "schedule",
  "publish",
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const QUEUE_NAME = "masthead";

let connection: Redis | null = null;
let warnedRedisDown = false;

export function getRedisConnection(): Redis {
  if (!connection) {
    const cfg = getConfig();
    connection = new IORedis(cfg.redisUrl, {
      maxRetriesPerRequest: null, // required by BullMQ
      enableReadyCheck: true,
      lazyConnect: false,
      retryStrategy: (times) => Math.min(times * 2_000, 30_000),
    });
    // Swallow connection errors — health checks surface them (§46);
    // an unreachable queue must degrade gracefully, never crash the process.
    connection.on("error", (err) => {
      if (!warnedRedisDown) {
        warnedRedisDown = true;
        log.warn("queue.redis_unreachable", { event: "redis_unreachable", error: err.message });
        setTimeout(() => (warnedRedisDown = false), 60_000); // re-warn at most 1/min
      }
    });
  }
  return connection;
}

export async function pingRedis(): Promise<boolean> {
  try {
    const r = getRedisConnection();
    const pong = await r.ping();
    return pong === "PONG";
  } catch {
    return false;
  }
}

export async function closeRedis(): Promise<void> {
  if (connection) {
    await connection.quit().catch(() => connection?.disconnect());
    connection = null;
  }
}

const log = createLogger("queue");

/** Enqueue with DB mirror + queue-size protection (§51). */
export async function enqueue<T extends Record<string, unknown>>(
  type: JobType,
  payload: T,
  opts: { dedupeKey?: string; delayMs?: number; maxAttempts?: number } = {},
): Promise<{ queueId: string; jobId: string } | null> {
  const cfg = getConfig();
  const queue = new Queue(QUEUE_NAME, { connection: getRedisConnection() });

  try {
    const counts = await queue.getJobCounts("waiting", "delayed");
    const inFlight = (counts.waiting ?? 0) + (counts.delayed ?? 0);
    if (inFlight >= cfg.limits.maxQueueSize) {
      log.error("queue.full", { event: "queue_full", inFlight });
      await db.systemEvent.create({
        data: {
          level: "ALERT",
          service: "queue",
          event: "QUEUE_FULL",
          message: `Refused job ${type}: queue at ${inFlight} ≥ ${cfg.limits.maxQueueSize}.`,
        },
      });
      return null;
    }

    const job = await queue.add(type, payload, {
      jobId: opts.dedupeKey, // BullMQ dedupes on jobId while the job exists
      delay: opts.delayMs ?? 0,
      attempts: opts.maxAttempts ?? cfg.limits.maxJobAttempts,
      backoff: { type: "exponential", delay: 2_000 },
      removeOnComplete: { count: 500 },
      removeOnFail: { count: 1_000 },
    });

    const record = await db.job.create({
      data: {
        queueId: String(job.id ?? ""),
        type,
        status: "QUEUED",
        maxAttempts: opts.maxAttempts ?? cfg.limits.maxJobAttempts,
        payloadJson: toJson(payload),
      },
    });

    log.info("queue.enqueued", { event: "enqueued", jobId: record.id, jobType: type });
    return { queueId: String(job.id ?? ""), jobId: record.id };
  } finally {
    await queue.close();
  }
}

/** Standard worker factory: stalled-job recovery is BullMQ-native (§22). */
export function createWorker(name: string, processor: Processor, concurrency = 2): Worker {
  const cfg = getConfig();
  return new Worker(QUEUE_NAME, processor, {
    connection: getRedisConnection(),
    concurrency: Math.min(concurrency, cfg.limits.maxConcurrentJobs),
    lockDuration: 120_000,
    stalledInterval: 60_000,
    maxStalledCount: 2,
  });
}
