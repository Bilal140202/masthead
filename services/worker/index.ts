/**
 * WORKER SERVICE — consumes the Masthead queue.
 * Job recovery (§22): BullMQ stalled-job detection requeues jobs whose worker
 * disappeared; failures are classified and retried with bounded backoff (§23).
 * A crash here must not kill the API — this process is independent.
 */
import { getConfig } from "@/lib/config";
import { createLogger } from "@/lib/logger";
import { createWorker, closeRedis, type JobType } from "@/lib/queue/jobs";
import { db } from "@/lib/db";
import { toJson } from "@/lib/json";
import { ClassifiedError } from "@/lib/integrations/errors";
import type { Job } from "bullmq";

const log = createLogger("worker");
const cfg = getConfig();

type Processor = (job: Job) => Promise<unknown>;

async function mirrorStart(job: Job): Promise<string | null> {
  const record = await db.job.findFirst({
    where: { queueId: String(job.id ?? ""), type: job.name },
  });
  if (!record) return null;
  await db.job.update({
    where: { id: record.id },
    data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() },
  });
  await db.jobAttempt.create({ data: { jobId: record.id, attempt: job.attemptsMade + 1 } });
  return record.id;
}

async function mirrorFinish(
  jobRecordId: string | null,
  status: "COMPLETED" | "FAILED" | "RETRYING",
  error: string,
  result?: unknown,
): Promise<void> {
  if (!jobRecordId) return;
  const finishedAt = new Date();
  if (status === "RETRYING") {
    await db.job.update({ where: { id: jobRecordId }, data: { status, error } });
    await db.jobAttempt.updateMany({
      where: { jobId: jobRecordId, finishedAt: null },
      data: { finishedAt, error },
    });
    return;
  }
  await db.job.update({
    where: { id: jobRecordId },
    data: { status, error, finishedAt, resultJson: toJson(result ?? {}) },
  });
  await db.jobAttempt.updateMany({
    where: { jobId: jobRecordId, finishedAt: null },
    data: { finishedAt, error },
  });
}

const processors: Partial<Record<JobType, Processor>> = {
  research: async () => {
    const { runResearch } = await import("@/lib/pipelines/research");
    return runResearch();
  },
  generate: async (job) => {
    const { generateForIdea } = await import("@/lib/pipelines/generate");
    const { ideaId } = job.data as { ideaId: string };
    return generateForIdea(ideaId);
  },
  critic: async (job) => {
    const { critiquePost } = await import("@/lib/pipelines/quality");
    const { postId, versionId } = job.data as { postId: string; versionId: string };
    return critiquePost(postId, versionId);
  },
  iterate: async (job) => {
    const { iteratePost } = await import("@/lib/pipelines/quality");
    const { postId, versionId, instruction } = job.data as {
      postId: string; versionId: string; instruction: string;
    };
    return iteratePost(postId, versionId, instruction);
  },
  publish: async (job) => {
    const { processOutboxItem } = await import("@/lib/pipelines/publish");
    const { outboxId } = job.data as { outboxId: string };
    return processOutboxItem(outboxId);
  },
  analytics: async (job) => {
    const { collectAnalytics, weeklyStrategyReport } = await import("@/lib/pipelines/analytics");
    if ((job.data as { weekly?: boolean })?.weekly) return weeklyStrategyReport();
    return collectAnalytics();
  },
  schedule: async () => {
    // Reserved: schedule bookkeeping is performed by the scheduler service loop.
    return { skipped: true };
  },
};

async function main() {
  log.info("worker.start", {
    event: "startup",
    publishingEnabled: cfg.publishingEnabledEnv,
    redisUrl: cfg.redisUrl.replace(/\/\/.*@/, "//[REDACTED]@"),
  });

  const worker = createWorker(
    "masthead-worker",
    async (job) => {
      const jobRecordId = await mirrorStart(job).catch(() => null);
      const processor = processors[job.name as JobType];
      if (!processor) {
        await mirrorFinish(jobRecordId, "FAILED", `Unknown job type: ${job.name}`);
        throw new Error(`Unknown job type: ${job.name}`);
      }
      try {
        const result = await processor(job);
        await mirrorFinish(jobRecordId, "COMPLETED", "", result);
        return result;
      } catch (err) {
        const kind = err instanceof ClassifiedError ? err.kind : "RETRYABLE";
        const message = err instanceof Error ? err.message : String(err);
        const willRetry =
          kind === "RETRYABLE" &&
          job.attemptsMade + 1 < (job.opts.attempts ?? cfg.limits.maxJobAttempts);
        await mirrorFinish(jobRecordId, willRetry ? "RETRYING" : "FAILED", message);
        log.error("worker.job_failed", {
          event: "job_failed", jobType: job.name, jobKind: kind, willRetry, error: message,
        });
        throw err; // BullMQ applies bounded backoff
      }
    },
    cfg.limits.maxConcurrentJobs,
  );

  worker.on("stalled", (jobId) => {
    log.warn("worker.stalled", { event: "stalled", jobId: String(jobId) });
  });

  const shutdown = async (signal: string) => {
    log.info("worker.shutdown", { event: "shutdown", signal });
    await worker.close();
    await db.$disconnect();
    await closeRedis();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  log.error("worker.fatal", { event: "fatal", error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
