/**
 * QUALITY PIPELINE (§31) — independent critics + CODE-OWNED policy decision.
 * LLM critics provide evidence; decideQuality() decides. Deterministic critics
 * (anti-slop, originality, platform validation) always run first.
 * Bounded revision loop via maxIterationsPerPost (§51).
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { chatJson } from "@/lib/integrations/nvidia/client";
import { criticPrompt } from "@/lib/core/prompts";
import { analyzeSlop } from "@/lib/core/antislop";
import { checkOriginality, type OriginalityCandidate } from "@/lib/core/originality";
import { checkClaims } from "@/lib/core/claims";
import { PLATFORM_CAPABILITIES } from "@/lib/core/validators";
import { decideQuality, type CriticVerdict } from "@/lib/core/decision";
import { fromJson } from "@/lib/json";
import { transitionPost, systemEvent } from "./shared";
import { notify } from "@/lib/integrations/discord/notifier";

const LLM_CRITICS = [
  "factuality",
  "voice",
  "platform_fit",
  "hook",
  "coherence",
  "editorial_value",
  "engagement_potential",
] as const;

export async function critiquePost(postId: string, versionId: string): Promise<void> {
  const cfg = getConfig();
  const post = await db.post.findUniqueOrThrow({ where: { id: postId } });
  const version = await db.postVersion.findUniqueOrThrow({ where: { id: versionId } });
  const variants = await db.platformVariant.findMany({ where: { versionId } });

  await transitionPost(postId, "QUALITY_REVIEW", { service: "quality", reason: "Critique starting" });

  const evaluations: CriticVerdict[] = [];
  const round = post.revisionRound;

  // ── Deterministic critics (code-owned) ────────────────────────────────────
  const slop = analyzeSlop(version.body);
  evaluations.push({
    critic: "anti_slop",
    verdict: slop.verdict,
    score: 1 - slop.score,
    evidence: slop.signals.map((s) => `${s.code}: ${s.message}`),
  });
  await db.qualityEvaluation.create({
    data: {
      versionId, postId, critic: "anti_slop",
      verdict: slop.verdict, score: 1 - slop.score,
      evidenceJson: JSON.stringify(slop.signals), round,
    },
  });

  const publishedBodies = (await db.postVersion.findMany({
    where: { post: { status: "PUBLISHED" }, postId: { not: postId } },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, body: true, hook: true },
  })) as unknown as OriginalityCandidate[];
  const originality = checkOriginality({ body: version.body, hook: version.hook }, publishedBodies);
  const originalityVerdict: CriticVerdict = {
    critic: "originality",
    verdict: originality.original ? "PASS" : "FAIL",
    score: originality.original ? 1 : Math.max(0, 1 - originality.maxSimilarity),
    evidence: originality.original ? ["No significant overlap with recent published content."] : originality.reasons,
  };
  evaluations.push(originalityVerdict);
  await db.qualityEvaluation.create({
    data: {
      versionId, postId, critic: "originality",
      verdict: originalityVerdict.verdict, score: originalityVerdict.score,
      evidenceJson: JSON.stringify(originality.reasons), round,
    },
  });

  // Repetition critic: overlap with RECENT published hooks (code-owned).
  const recentHooks = publishedBodies.slice(0, 10).map((p) => p.hook ?? "");
  const hookRepeat = recentHooks.some((h) => h && version.hook && h.trim().toLowerCase() === version.hook.trim().toLowerCase());
  evaluations.push({
    critic: "repetition",
    verdict: hookRepeat ? "FAIL" : "PASS",
    score: hookRepeat ? 0 : 1,
    evidence: hookRepeat ? ["Exact hook reuse detected in recent published posts."] : ["No hook repetition detected."],
  });

  // Platform validation (deterministic, §34)
  const platformIssues = variants.flatMap((v) => {
    const report = fromJson<{ valid: boolean; issues: Array<{ code: string; message: string }> }>(v.validationJson, { valid: true, issues: [] });
    return report.issues.map((i) => `${v.platform}: ${i.message}`);
  });
  const platformVerdict: CriticVerdict = {
    critic: "platform_validation",
    verdict: platformIssues.length ? "FAIL" : "PASS",
    score: platformIssues.length ? 0 : 1,
    evidence: platformIssues.length ? platformIssues : ["All platform variants pass deterministic validation."],
  };
  evaluations.push(platformVerdict);

  // Claims ledger gate (§27): FACT claims need sources.
  const claims = fromJson<Array<{ statement: string; claimType: string; sourceUrl?: string; evidence?: string }>>(version.claimsJson, []);
  const claimCheck = checkClaims(claims as never);
  evaluations.push({
    critic: "claim_ledger",
    verdict: claimCheck.ok ? "PASS" : "FAIL",
    score: claimCheck.ok ? 1 : 0,
    evidence: claimCheck.ok ? ["All claims properly typed and sourced."] : claimCheck.problems,
  });

  // ── LLM critics (evidence only) ───────────────────────────────────────────
  const recentForContext = publishedBodies.slice(0, 5).map((p) => p.body.slice(0, 200)).join("\n---\n");
  for (const critic of LLM_CRITICS) {
    try {
      const { data } = await chatJson<{ verdict: string; score: number; evidence: string[] }>(
        [{
          role: "user",
          content: criticPrompt(
            critic,
            version.body,
            critic === "repetition" || critic === "originality"
              ? `Recent published content for comparison:\n${recentForContext}`
              : `Platforms: ${variants.map((v) => v.platform).join(", ")}. Claims used: ${JSON.stringify(claims).slice(0, 1500)}`,
          ),
        }],
        (raw) => {
          const out = raw as { verdict: string; score: number; evidence: string[] };
          if (!["PASS", "WARN", "FAIL"].includes(out.verdict)) throw new Error("Invalid verdict");
          return { verdict: out.verdict, score: Math.max(0, Math.min(1, Number(out.score) || 0)), evidence: out.evidence ?? [] };
        },
        { model: cfg.models.critic, temperature: 0.2, maxTokens: 1_200 },
      );
      evaluations.push({ critic, verdict: data.verdict as CriticVerdict["verdict"], score: data.score, evidence: data.evidence });
      await db.qualityEvaluation.create({
        data: {
          versionId, postId, critic, verdict: data.verdict, score: data.score,
          evidenceJson: JSON.stringify(data.evidence), round,
        },
      });
    } catch (err) {
      await systemEvent("WARN", "quality", "CRITIC_ERROR", `Critic ${critic} failed: ${err instanceof Error ? err.message : String(err)}`, { postId });
      evaluations.push({ critic, verdict: "FAIL", score: 0, evidence: [`Critic error (fail-closed): ${err instanceof Error ? err.message : String(err)}`] });
    }
  }

  // ── Policy decision (code owns it, §31) ───────────────────────────────────
  const decision = decideQuality({
    evaluations: evaluations.map((e) => ({ critic: e.critic, verdict: e.verdict, score: e.score, evidence: e.evidence })),
    revisionRound: round,
    maxRounds: cfg.limits.maxIterationsPerPost,
  });

  if (decision.decision === "QUALITY_PASSED") {
    await transitionPost(postId, "QUALITY_PASSED", { service: "quality", reason: decision.summary });
    await transitionPost(postId, "WAITING_APPROVAL", { service: "quality", reason: "Awaiting human approval" });
    await notify("APPROVAL_REQUESTED", {
      title: "Post awaiting approval",
      description: `${post.topic}\n\n${decision.summary}\n\nReview it: ${cfg.appUrl}/dashboard/posts/${postId}`,
      url: `${cfg.appUrl}/dashboard/posts/${postId}`,
      level: "info",
    });
  } else if (decision.decision === "REVISING") {
    await transitionPost(postId, "REVISING", { service: "quality", reason: decision.summary });
    await enqueue("iterate", {
      postId,
      versionId,
      instruction: "Address the failing critics' evidence. Preserve the core idea.",
      feedback: evaluations.filter((e) => e.verdict === "FAIL").map((e) => ({ critic: e.critic, evidence: e.evidence })),
    });
  } else {
    await db.post.update({ where: { id: postId }, data: { failureReason: decision.summary } });
    await transitionPost(postId, "REJECTED", { service: "quality", reason: decision.summary });
    await notify("SYSTEM_ALERT", {
      title: "Post rejected by quality gate",
      description: `${post.topic}\n\n${decision.summary}`,
      level: "warn",
    });
  }

  await db.qualityEvaluation.create({
    data: {
      versionId, postId, critic: "decision",
      verdict: decision.decision === "QUALITY_PASSED" ? "PASS" : "FAIL",
      score: decision.decision === "QUALITY_PASSED" ? 1 : 0,
      evidenceJson: JSON.stringify(decision.failingCritics), round,
    },
  });
}

/**
 * ITERATION (§38): instruction + current version → new version → quality → review.
 * Never overwrites previous versions. Bounded by maxIterationsPerPost.
 */
export async function iteratePost(
  postId: string,
  versionId: string,
  instruction: string,
  opts: { fromHuman?: boolean; feedback?: Array<{ critic: string; evidence: string[] }> } = {},
): Promise<void> {
  const cfg = getConfig();
  const post = await db.post.findUniqueOrThrow({ where: { id: postId } });

  if (post.revisionRound >= cfg.limits.maxIterationsPerPost) {
    await systemEvent("WARN", "quality", "ITERATION_LIMIT", `Post ${postId} hit the iteration limit (${cfg.limits.maxIterationsPerPost}).`, { postId });
    if (post.status === "ITERATING") await transitionPost(postId, "CANCELLED", { service: "quality", reason: "Iteration limit reached" });
    return;
  }

  await db.post.update({ where: { id: postId }, data: { revisionRound: { increment: 1 } } });
  const { generateForIdea } = await import("./generate");
  const ideaId = post.ideaId;
  if (!ideaId) {
    await transitionPost(postId, "FAILED", { service: "quality", reason: "Post has no idea reference" });
    return;
  }

  const result = await generateForIdea(ideaId, {
    iterationInstruction: instruction,
    existingPostId: postId,
  });
  if (!result) {
    await transitionPost(postId, "FAILED", { service: "quality", reason: "Generation failed" });
  }
  void opts;
  void versionId;
}
