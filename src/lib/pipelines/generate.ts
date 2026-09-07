/**
 * GENERATION PIPELINE (§10 PHASE 10) — idea → post + version 1 + platform variants.
 * The writer NEVER sees platform limits (§34) — validation is deterministic code.
 * Never publishes; the pipeline stops at WAITING_APPROVAL (§18).
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { chatJson } from "@/lib/integrations/nvidia/client";
import { writerPrompt } from "@/lib/core/prompts";
import { DEFAULT_VOICE, parseVoiceConfig, serializeVoiceConfig, voiceToPromptFragment } from "@/lib/core/voice";
import { PLATFORM_CAPABILITIES, type Platform } from "@/lib/core/validators";
import { enqueue } from "@/lib/queue/jobs";
import { transitionPost, systemEvent } from "./shared";

interface WriterOutput {
  format: "SINGLE" | "THREAD";
  body: string;
  thread_items: string[];
  hook: string;
  claims_used: Array<{
    statement: string;
    claimType: string;
    sourceUrl?: string;
    evidence?: string;
    confidence?: number;
  }>;
}

export interface GenerateResult {
  postId: string;
  versionId: string;
}

export async function generateForIdea(ideaId: string, opts: { iterationInstruction?: string; existingPostId?: string } = {}): Promise<GenerateResult | null> {
  const cfg = getConfig();
  const idea = await db.idea.findUnique({
    where: { id: ideaId },
    include: { angles: true, researchItem: { include: { claims: true } } },
  });
  if (!idea) throw new Error(`Idea ${ideaId} not found`);

  const chosenAngle = idea.angles.find((a) => a.chosen) ?? idea.angles[0];
  const angleText = chosenAngle?.statement ?? idea.title;

  const voiceProfile =
    (await db.voiceProfile.findFirst({ where: { isDefault: true } })) ??
    (await db.voiceProfile.create({ data: { name: "default", isDefault: true, configJson: serializeVoiceConfig(DEFAULT_VOICE) } }));
  const voice = parseVoiceConfig(voiceProfile.configJson);

  const claimsJson = JSON.stringify(
    (idea.researchItem?.claims ?? []).map((c) => ({
      statement: c.statement,
      claimType: c.claimType,
      sourceUrl: c.sourceUrl,
      evidence: c.evidence,
    })),
    null,
    1,
  ).slice(0, 4000);

  // Create or reuse the post. Created at STRATEGIZED: idea already has angles.
  const post = opts.existingPostId
    ? await db.post.findUniqueOrThrow({ where: { id: opts.existingPostId } })
    : await db.post.create({
        data: {
          ideaId: idea.id,
          topic: angleText,
          status: "STRATEGIZED",
          voiceProfileId: voiceProfile.id,
        },
      });

  const { data: draft } = await chatJson<WriterOutput>(
    [
      {
        role: "user",
        content: writerPrompt({
          topic: idea.title,
          angle: angleText,
          voice: voiceToPromptFragment(voice),
          claimsJson,
          iterationInstruction: opts.iterationInstruction,
        }),
      },
    ],
    (raw) => {
      const out = raw as WriterOutput;
      if (!out || (out.format === "SINGLE" && !out.body) || (out.format === "THREAD" && !Array.isArray(out.thread_items))) {
        throw new Error("Writer returned incomplete draft");
      }
      return out;
    },
    { model: cfg.models.writer, temperature: 0.85 },
  );

  const versionNumber = (await db.postVersion.count({ where: { postId: post.id } })) + 1;
  const version = await db.postVersion.create({
    data: {
      postId: post.id,
      versionNumber,
      body: draft.format === "SINGLE" ? draft.body : draft.thread_items.join("\n\n"),
      hook: draft.hook ?? "",
      instruction: opts.iterationInstruction ?? "",
      authorType: "AI",
      voiceJson: serializeVoiceConfig(voice),
      claimsJson: JSON.stringify(draft.claims_used ?? []),
    },
  });

  // Platform variants: generated per-platform, then DETERMINISTICALLY validated.
  const variantSpecs: Array<{ platform: Platform; body: string; isThread: boolean; items: string[] }> =
    draft.format === "THREAD"
      ? [
          { platform: "X", body: draft.thread_items.join("\n\n"), isThread: true, items: draft.thread_items },
          { platform: "THREADS", body: draft.thread_items.join("\n\n"), isThread: true, items: draft.thread_items },
        ]
      : [
          { platform: "X", body: draft.body, isThread: false, items: [] },
          { platform: "THREADS", body: draft.body, isThread: false, items: [] },
        ];

  for (const spec of variantSpecs) {
    const report = PLATFORM_CAPABILITIES[spec.platform].validate(spec.body, spec.isThread, spec.items);
    await db.platformVariant.create({
      data: {
        versionId: version.id,
        postId: post.id,
        platform: spec.platform,
        body: spec.body,
        threadItems: JSON.stringify(spec.items),
        isThread: spec.isThread,
        validationJson: JSON.stringify(report),
      },
    });
  }

  await db.post.update({ where: { id: post.id }, data: { currentVersionId: version.id } });
  if (post.status !== "DRAFTED") await transitionPost(post.id, "DRAFTED", { service: "generate", reason: "New version drafted" });

  await enqueue("critic", { postId: post.id, versionId: version.id });
  await systemEvent("INFO", "generate", "DRAFT_CREATED", `Post ${post.id} version ${versionNumber} drafted.`, { postId: post.id });
  return { postId: post.id, versionId: version.id };
}
