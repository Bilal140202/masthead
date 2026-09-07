/**
 * Post state transition helper — the ONLY way pipeline code changes post status.
 * Wraps the state machine with DB persistence and observability.
 */
import { db } from "@/lib/db";
import { canTransition, type PostState } from "@/lib/core/state-machine";
import { createLogger } from "@/lib/logger";
import { toJson } from "@/lib/json";

const log = createLogger("pipeline");

export async function transitionPost(
  postId: string,
  to: PostState,
  ctx: { service: string; reason?: string; extra?: Record<string, unknown> },
): Promise<void> {
  const post = await db.post.findUnique({ where: { id: postId }, select: { id: true, status: true } });
  if (!post) throw new Error(`Post ${postId} not found`);

  const from = post.status as PostState;
  if (!canTransition(from, to)) {
    const message = `Illegal transition ${from} → ${to} for post ${postId} (service: ${ctx.service}).`;
    await db.systemEvent.create({
      data: {
        level: "ALERT",
        service: ctx.service,
        event: "ILLEGAL_TRANSITION",
        message,
        contextJson: toJson({ postId, from, to, ...ctx.extra }),
      },
    });
    log.error("pipeline.illegal_transition", { postId, from, to, event: "illegal_transition" });
    throw new Error(message);
  }

  await db.post.update({ where: { id: postId }, data: { status: to } });
  log.info("pipeline.transition", { postId, event: "transition", from, to, reason: ctx.reason ?? "" });
}

/** Record a system event (observability + emergency-safety evidence trail). */
export async function systemEvent(
  level: "INFO" | "WARN" | "ALERT" | "ERROR",
  service: string,
  event: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  await db.systemEvent.create({
    data: { level, service, event, message, contextJson: toJson(context ?? {}) },
  });
  if (level === "ALERT" || level === "ERROR") {
    log.error("pipeline.event", { event, service, message });
  }
}
