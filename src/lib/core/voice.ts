/**
 * VOICE ENGINE (§29) — per-installation voice configuration.
 * Approved content becomes voice memory; rejected content NEVER becomes
 * positive training material.
 */
import { z } from "zod";
import { fromJson, toJson } from "@/lib/json";

export const voiceConfigSchema = z.object({
  tone: z.string().default("direct, analytical, first-person"),
  sentence_length: z.enum(["short", "medium", "varied"]).default("varied"),
  vocabulary: z.enum(["plain", "technical", "mixed"]).default("mixed"),
  humor: z.enum(["none", "dry", "playful"]).default("dry"),
  directness: z.number().min(0).max(1).default(0.85),
  technical_depth: z.number().min(0).max(1).default(0.6),
  opinion_strength: z.number().min(0).max(1).default(0.7),
  punctuation: z.string().default("standard, minimal exclamation"),
  emoji_usage: z.enum(["none", "rare", "moderate"]).default("none"),
  hashtag_usage: z.enum(["none", "minimal", "moderate"]).default("minimal"),
  hook_preferences: z.array(z.string()).default([
    "Open with the specific claim or number",
    "Open with the tension between expectation and reality",
  ]),
  ending_preferences: z.array(z.string()).default([
    "End on the sharpest sentence, not a summary",
    "No CTA unless it carries information",
  ]),
  forbidden_patterns: z.array(z.string()).default([
    "No engagement bait",
    "No 'In today's world' openings",
    "No fabricated personal anecdotes",
  ]),
});

export type VoiceConfig = z.infer<typeof voiceConfigSchema>;

export const DEFAULT_VOICE: VoiceConfig = voiceConfigSchema.parse({});

export function parseVoiceConfig(raw: string | null | undefined): VoiceConfig {
  const parsed = voiceConfigSchema.safeParse(fromJson<Record<string, unknown>>(raw, {}));
  return parsed.success ? parsed.data : DEFAULT_VOICE;
}

export function serializeVoiceConfig(config: VoiceConfig): string {
  return toJson(config);
}

/** Compact rendering injected into writer prompts. */
export function voiceToPromptFragment(v: VoiceConfig): string {
  return [
    `Tone: ${v.tone}`,
    `Sentence length: ${v.sentence_length}`,
    `Vocabulary: ${v.vocabulary}`,
    `Humor: ${v.humor}`,
    `Directness: ${v.directness.toFixed(2)} (1 = blunt)`,
    `Technical depth: ${v.technical_depth.toFixed(2)}`,
    `Opinion strength: ${v.opinion_strength.toFixed(2)}`,
    `Punctuation: ${v.punctuation}`,
    `Emoji usage: ${v.emoji_usage}`,
    `Hashtags: ${v.hashtag_usage}`,
    `Hook preferences: ${v.hook_preferences.join("; ")}`,
    `Ending preferences: ${v.ending_preferences.join("; ")}`,
    `Forbidden: ${v.forbidden_patterns.join("; ")}`,
  ].join("\n");
}

/**
 * Voice memory: extract simple, durable observations from APPROVED content only.
 */
export function extractVoiceMemory(body: string): Record<string, string> {
  return {
    avg_sentence_words: String(
      Math.round(
        body
          .split(/[.!?]+/)
          .filter((s) => s.trim().length > 0)
          .reduce((acc, s) => acc + s.trim().split(/\s+/).length, 0) /
          Math.max(1, body.split(/[.!?]+/).filter((s) => s.trim().length > 0).length),
      ),
    ),
    uses_numbers: /\d/.test(body) ? "yes" : "no",
    length_chars: String(body.length),
  };
}
