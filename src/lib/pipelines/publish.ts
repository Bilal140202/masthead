/**
 * PUBLISH PIPELINE (§18, §19, §20, §42, §43) — the safety-critical path.
 *
 *   APPROVED → OUTBOX → PUBLISH_REQUESTED → PROVIDER_ACCEPTED → PUBLISHED
 *
 * Every attempt re-verifies, IN ORDER:
 *   1. kill switch (immediately before publication)
 *   2. approval still valid for THIS version (current version check)
 *   3. idempotency: unique (post, version, platform) at DB level + pre-check
 *   4. daily publication cap (resource protection)
 *   5. provider call with typed error handling
 * On ANY ambiguity → STOP PUBLISHING (§43). Never guess.
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { BufferPublisher, channelRefFor } from "@/lib/integrations/buffer/adapter";
import { ClassifiedError } from "@/lib/integrations/errors";
import { checkIdempotency, idempotencyKey } from "@/lib/core/idempotency";
import { assertPublishingAllowed } from "@/lib/core/kill-switch";
import { backoffMs } from "@/lib/integrations/errors";
import { transitionPost, systemEvent } from "./shared";
import { notify } from "@/lib/integrations/discord/notifier";
import { fromJson } from "@/lib/json";

const publisher = new BufferPublisher();

export async function processOutboxItem(outboxId: string): Promise<{ published: boolean; skipped?: string }> {
  const cfg = getConfig();
  const outbox = await db.publicationOutbox.findUniqueOrThrow({ where: { id: outboxId } });
  const post = await db.post.findUniqueOrThrow({ where: { id: outbox.postId } });

  // ── 1. Kill switch, checked FIRST and IMMEDIATELY (§42) ──────────────────
  await assertPublishingAllowed();

  // ── 2. Approval validity: version must be current AND post approved-ish ──
  if (!["APPROVED", "SCHEDULED", "PUBLISHING"].includes(post.status)) {
    await db.publicationOutbox.update({
      where: { id: outboxId },
      data: { status: "SKIPPED", lastError: `Post status is ${post.status}; not approved for publishing.` },
    });
    return { published: false, skipped: `Post status ${post.status}` };
  }
  if (post.currentVersionId !== outbox.versionId) {
    await db.publicationOutbox.update({
      where: { id: outboxId },
      data: { status: "SKIPPED", lastError: "Version is not the current approved version (stale approval)." },
    });
    await systemEvent("ALERT", "publish", "STALE_APPROVAL", `Outbox ${outboxId}: version ${outbox.versionId} is not current. Publishing refused.`, { postId: post.id });
    return { published: false, skipped: "stale_version" };
  }

  // ── 3. Idempotency (§20): DB unique constraint + pre-check ───────────────
  const key = idempotencyKey(outbox.postId, outbox.versionId, outbox.platform as never);
  const existing = await db.publication.findUnique({ where: { postId_versionId_platform: { postId: outbox.postId, versionId: outbox.versionId, platform: outbox.platform } } });
  const dup = checkIdempotency(existing ? { id: existing.id, platform: existing.platform, externalUrl: existing.externalUrl } : null);
  if (dup.duplicate) {
    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "SKIPPED", lastError: "Duplicate publication refused (idempotency)." } });
    return { published: false, skipped: "duplicate" };
  }

  // ── 4. Daily cap (§51) ────────────────────────────────────────────────────
  const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);
  const publishedToday = await db.publication.count({ where: { publishedAt: { gte: startOfDay } } });
  if (publishedToday >= cfg.limits.maxDailyPublications) {
    throw new ClassifiedError(`Daily publication cap reached (${cfg.limits.maxDailyPublications}).`, "RETRYABLE");
  }

  // ── 5. Publish ────────────────────────────────────────────────────────────
  if (outbox.status !== "PUBLISHING") {
    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "PUBLISH_REQUESTED", attempts: { increment: 1 } } });
    await transitionPost(post.id, "PUBLISHING", { service: "publish", reason: "Publication starting" });
  }

  const variant = await db.platformVariant.findFirst({
    where: { versionId: outbox.versionId, platform: outbox.platform },
  });
  if (!variant) throw new ClassifiedError(`No variant for ${outbox.platform} on version ${outbox.versionId}.`, "NON_RETRYABLE");
  const validation = fromJson<{ valid: boolean }>(variant.validationJson, { valid: false });
  if (!validation.valid) {
    await transitionPost(post.id, "BLOCKED", { service: "publish", reason: "Deterministic validation failed before publish — refusing to guess." });
    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "FAILED", lastError: "Validation failed; post blocked." } });
    return { published: false, skipped: "invalid_variant" };
  }

  try {
    const result = await publisher.publish({
      platform: outbox.platform as never,
      body: variant.body,
      threadItems: fromJson<string[]>(variant.threadItems, []),
      isThread: variant.isThread,
      scheduledFor: outbox.scheduledFor,
      channelRef: channelRefFor(outbox.platform as never),
    });

    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "PROVIDER_ACCEPTED" } });
    await db.publication.create({
      data: {
        outboxId,
        postId: outbox.postId,
        versionId: outbox.versionId,
        platform: outbox.platform,
        externalId: result.externalId,
        externalUrl: result.externalUrl,
        rawResponseJson: result.rawJson,
      },
    });
    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "PUBLISHED" } });
    if (post.status !== "PUBLISHED") await transitionPost(post.id, "PUBLISHED", { service: "publish", reason: "Provider accepted" });
    await db.schedule.updateMany({ where: { postId: outbox.postId, versionId: outbox.versionId, status: "ACTIVE" }, data: { status: "FIRED" } });

    await notify("PUBLISHED", {
      title: `Published to ${outbox.platform}`,
      description: (variant.body || "").slice(0, 500),
      url: result.externalUrl || undefined,
      level: "info",
    });
    await systemEvent("INFO", "publish", "PUBLISHED", `Published post ${outbox.postId} (${outbox.platform}).`, { postId: outbox.postId });
    return { published: true };
  } catch (err) {
    const kind = err instanceof ClassifiedError ? err.kind : "RETRYABLE";
    const message = err instanceof Error ? err.message : String(err);

    if (kind === "RETRYABLE" && outbox.attempts < outbox.maxAttempts) {
      const retryAt = new Date(Date.now() + backoffMs(outbox.attempts));
      await db.publicationOutbox.update({
        where: { id: outboxId },
        data: { status: "FAILED", lastError: message, nextRetryAt: retryAt },
      });
      await transitionPost(post.id, "SCHEDULED", { service: "publish", reason: `Retryable failure; retry scheduled` });
      await systemEvent("WARN", "publish", "PUBLISH_RETRY", message, { postId: outbox.postId, retryAt: retryAt.toISOString() });
      return { published: false };
    }

    // Non-retryable or attempts exhausted: BLOCK everything (§43 — never guess).
    await db.publicationOutbox.update({ where: { id: outboxId }, data: { status: "FAILED", lastError: message, nextRetryAt: null } });
    if (["SCHEDULED", "PUBLISHING"].includes(post.status)) {
      await transitionPost(post.id, "BLOCKED", { service: "publish", reason: `Publishing failed hard: ${message}` });
    }
    await notify("PUBLISH_FAILED", { title: `Publishing failed (${outbox.platform})`, description: message, level: "error" });
    await systemEvent("ALERT", "publish", "PUBLISH_FAILED", message, { postId: outbox.postId, platform: outbox.platform });
    throw err;
  }
}

/** Create outbox rows for an approved version (used by the scheduling flow). */
export async function createOutboxForVersion(postId: string, versionId: string, platforms: string[], scheduledFor: Date): Promise<string[]> {
  const ids: string[] = [];
  for (const platform of platforms) {
    const key = idempotencyKey(postId, versionId, platform as never);
    const existing = await db.publicationOutbox.findUnique({ where: { idempotencyKey: key } });
    if (existing) continue;
    const row = await db.publicationOutbox.create({
      data: { postId, versionId, platform, idempotencyKey: key, status: "OUTBOX", scheduledFor },
    });
    ids.push(row.id);
  }
  return ids;
}
