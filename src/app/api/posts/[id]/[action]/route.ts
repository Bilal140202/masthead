/**
 * POST /api/posts/[id]/[action] — the human control surface (§18, §37, §38).
 *   approve   — version-specific; guards state AND current version (§18)
 *   reject    — from WAITING_APPROVAL
 *   iterate   — instruction-driven new version; never overwrites (§38)
 *   schedule  — APPROVED → SCHEDULED with a persisted Schedule row (§39)
 *   unblock / retry — explicit operator recovery from BLOCKED / FAILED
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/auth/guard";
import { checkApprovalGuard, canTransition } from "@/lib/core/state-machine";
import { transitionPost, systemEvent } from "@/lib/pipelines/shared";
import { enqueue } from "@/lib/queue/jobs";
import { notify } from "@/lib/integrations/discord/notifier";
import { extractVoiceMemory } from "@/lib/core/voice";
import { fromJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string; action: string }> }) {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;
  const user = auth;

  const { id: postId, action } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as {
    versionId?: string;
    instruction?: string;
    scheduledFor?: string;
    platforms?: string[];
  };

  const post = await db.post.findUnique({ where: { id: postId } });
  if (!post) return NextResponse.json({ error: "Post not found." }, { status: 404 });

  try {
    switch (action) {
      // ── APPROVE (§18) ────────────────────────────────────────────────────
      case "approve": {
        const versionId = body.versionId ?? post.currentVersionId ?? "";
        const guard = checkApprovalGuard({
          postStatus: post.status as never,
          postCurrentVersionId: post.currentVersionId,
          requestedVersionId: versionId,
        });
        if (!guard.ok) return NextResponse.json({ error: guard.reason }, { status: 409 });

        // Approval identifies: post, version, timestamp, user (§18).
        await db.approvalEvent.create({
          data: { postId, versionId, userId: user.id, action: "APPROVE", comment: body.instruction ?? "" },
        });

        // Approved content becomes voice memory (§29).
        const version = await db.postVersion.findUnique({ where: { id: versionId } });
        if (version && post.voiceProfileId) {
          const memory = extractVoiceMemory(version.body);
          const profile = await db.voiceProfile.findUnique({ where: { id: post.voiceProfileId } });
          if (profile) {
            const mem = fromJson<Array<Record<string, string>>>(profile.memoryJson, []);
            mem.push({ postId, ...memory });
            await db.voiceProfile.update({
              where: { id: profile.id },
              data: { memoryJson: JSON.stringify(mem.slice(-50)) },
            });
          }
        }

        await transitionPost(postId, "APPROVED", { service: "review", reason: `Approved by ${user.email}` });
        await systemEvent("INFO", "review", "APPROVED", `Post ${postId} version approved by ${user.id}.`, { postId, versionId });
        return NextResponse.json({ ok: true, status: "APPROVED" });
      }

      // ── REJECT ───────────────────────────────────────────────────────────
      case "reject": {
        if (!canTransition(post.status as never, "REJECTED")) {
          return NextResponse.json({ error: `Cannot reject a ${post.status} post.` }, { status: 409 });
        }
        await db.approvalEvent.create({
          data: { postId, versionId: body.versionId ?? post.currentVersionId ?? "", userId: user.id, action: "REJECT", comment: body.instruction ?? "" },
        });
        await transitionPost(postId, "REJECTED", { service: "review", reason: `Rejected by ${user.email}` });
        return NextResponse.json({ ok: true, status: "REJECTED" });
      }

      // ── ITERATE (§38) ────────────────────────────────────────────────────
      case "iterate": {
        const instruction = (body.instruction ?? "").trim();
        if (instruction.length < 3) {
          return NextResponse.json({ error: "Provide an iteration instruction." }, { status: 400 });
        }
        if (!canTransition(post.status as never, "ITERATING")) {
          return NextResponse.json({ error: `Cannot iterate from ${post.status}.` }, { status: 409 });
        }
        await db.approvalEvent.create({
          data: { postId, versionId: body.versionId ?? post.currentVersionId ?? "", userId: user.id, action: "ITERATE", comment: instruction },
        });
        await transitionPost(postId, "ITERATING", { service: "review", reason: `Iterate: ${instruction.slice(0, 80)}` });
        await enqueue("iterate", {
          postId,
          versionId: post.currentVersionId ?? "",
          instruction,
        });
        return NextResponse.json({ ok: true, status: "ITERATING" });
      }

      // ── SCHEDULE (§39) ───────────────────────────────────────────────────
      case "schedule": {
        if (post.status !== "APPROVED" && post.status !== "SCHEDULED") {
          return NextResponse.json({ error: `Scheduling requires APPROVED (post is ${post.status}).` }, { status: 409 });
        }
        if (post.currentVersionId !== (body.versionId ?? post.currentVersionId)) {
          return NextResponse.json({ error: "Stale version — re-review the latest version." }, { status: 409 });
        }
        const when = body.scheduledFor ? new Date(body.scheduledFor) : null;
        if (!when || Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) {
          return NextResponse.json({ error: "Provide a future date/time." }, { status: 400 });
        }
        const platforms = (body.platforms ?? ["X"]).filter((p) => ["X", "THREADS"].includes(p));
        if (platforms.length === 0) return NextResponse.json({ error: "Pick at least one platform." }, { status: 400 });

        for (const platform of platforms) {
          await db.schedule.create({
            data: { postId, versionId: post.currentVersionId!, platform, scheduledFor: when },
          });
        }
        if (post.status === "APPROVED") {
          await transitionPost(postId, "SCHEDULED", { service: "review", reason: `Scheduled for ${when.toISOString()}` });
        }
        await db.approvalEvent.create({
          data: { postId, versionId: post.currentVersionId ?? "", userId: user.id, action: "SCHEDULE", comment: when.toISOString() },
        });
        await notify("APPROVAL_REQUESTED", {
          title: `Post scheduled for ${platforms.join(", ")}`,
          description: `At ${when.toISOString()}. Kill switch remains active until the moment of publishing.`,
          level: "info",
        });
        return NextResponse.json({ ok: true, status: "SCHEDULED" });
      }

      // ── Operator recovery: unblock / retry ───────────────────────────────
      case "unblock":
      case "retry": {
        if (!canTransition(post.status as never, "SCHEDULED")) {
          return NextResponse.json({ error: `Cannot recover from ${post.status}.` }, { status: 409 });
        }
        await transitionPost(postId, "SCHEDULED", { service: "review", reason: `Operator ${action} by ${user.email}` });
        await systemEvent("INFO", "review", "OPERATOR_RECOVERY", `Post ${postId} ${action} by ${user.email}.`, { postId });
        return NextResponse.json({ ok: true, status: "SCHEDULED" });
      }

      case "cancel": {
        if (!canTransition(post.status as never, "CANCELLED")) {
          return NextResponse.json({ error: `Cannot cancel from ${post.status}.` }, { status: 409 });
        }
        await db.schedule.updateMany({ where: { postId, status: "ACTIVE" }, data: { status: "CANCELLED" } });
        await transitionPost(postId, "CANCELLED", { service: "review", reason: `Cancelled by ${user.email}` });
        return NextResponse.json({ ok: true, status: "CANCELLED" });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 404 });
    }
  } catch (err) {
    await systemEvent("ERROR", "review", "ACTION_FAILED", err instanceof Error ? err.message : String(err), { postId, action });
    return NextResponse.json({ error: err instanceof Error ? err.message : "Action failed." }, { status: 500 });
  }
}
