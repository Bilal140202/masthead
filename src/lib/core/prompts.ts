/**
 * PROMPT TEMPLATES (versioned) — prompts NEVER contain platform limits (§34)
 * and NEVER control state. All outputs are JSON, validated by application code.
 * PROMPT_VERSIONS bump when template semantics change (§57).
 */

export const PROMPT_VERSIONS = {
  research: "1.0.0",
  strategize: "1.0.0",
  writer: "1.0.0",
  critic: "1.0.0",
  iterate: "1.0.0",
  analytics: "1.0.0",
  strategy: "1.0.0",
} as const;

const JSON_ONLY =
  "Respond with valid JSON only. No markdown fences, no commentary, no trailing text.";

export interface ResearchPromptInput {
  categories: string[];
  count: number;
  context?: string;
}

export function researchPrompt(input: ResearchPromptInput): string {
  return `You are the research desk of an editorial operation. Find things worth saying something original about — not trending news to rewrite.

Categories: ${input.categories.join(", ")}
${input.context ? `Recent memory (avoid repeating): ${input.context}` : ""}

Produce ${input.count} distinct research items. Each must be:
- specific (a development, a number, a shift, a tension, an overlooked fact)
- something an informed practitioner could hold an ORIGINAL opinion about
- NOT a listicle, NOT a hot-take template, NOT rewritten headlines

${JSON_ONLY}
Schema: {"items":[{"topic":"...","summary":"2-3 sentences with concrete specifics","category":"one of: ${input.categories.join("|")}","sourceType":"MODEL|EVERGREEN","score":0.0-1.0,"claims":[{"statement":"...","claimType":"FACT|OPINION|INFERENCE|SPECULATION","sourceUrl":"https://... or empty if not FACT","evidence":"why you believe this","confidence":0.0-1.0}]}]}

Rules:
- Every FACT claim MUST carry a real source URL you are confident exists. If unsure, downgrade to INFERENCE or SPECULATION.
- NEVER fabricate statistics, quotes, or personal experiences.
- Score honestly: 1.0 means "many people would genuinely want an original take on this".`;
}

export function strategizePrompt(topic: string, summary: string): string {
  return `You are the strategy desk. Given a research item, decide what is worth publishing.

Research item: "${topic}"
Summary: ${summary}

Produce:
1. An assessment: is there a genuinely original angle here for a practitioner audience? Be honest — "no" is a valid answer.
2. If yes: 2-3 distinct angles. Each angle = one sentence stating the position/tension, plus the editorial rationale.

${JSON_ONLY}
Schema: {"worth_publishing":true|false,"reason":"...","angles":[{"statement":"...","rationale":"..."}]}`;
}

export interface WriterPromptInput {
  topic: string;
  angle: string;
  voice: string;
  claimsJson: string;
  iterationInstruction?: string;
  previousVersion?: string;
  criticFeedback?: string;
}

export function writerPrompt(input: WriterPromptInput): string {
  return `You are the staff writer. Write ONE social post.

Topic: ${input.topic}
Angle: ${input.angle}
Voice profile (MUST follow):
${input.voice}

Verified claims available (use only these; do not invent facts):
${input.claimsJson || "[]"}

${input.previousVersion ? `Previous version (iterate on it):\n"""\n${input.previousVersion}\n"""` : ""}
${input.iterationInstruction ? `Human iteration instruction: "${input.iterationInstruction}"` : ""}
${input.criticFeedback ? `Critic feedback to address:\n- ${input.criticFeedback.join("\n- ")}` : ""}

Hard rules:
- One specific idea, stated sharply. A human reason to publish must exist.
- Facts only from the claims list. Never fabricate statistics, quotes, experiences.
- Opinions must read as opinions. Speculation must be labeled ("I suspect", "my read").
- No engagement bait, no forced CTA, no generic AI intro, max 2 hashtags, max 1 emoji.
- If PLATFORM_HINT says single post: one self-contained post under the platform limit.
- If PLATFORM_HINT says thread: an ordered thread; item 1 must hook; each item must stand alone.

${JSON_ONLY}
Schema: {"format":"SINGLE|THREAD","body":"the full post for a single-format post (empty for THREAD)","thread_items":["item1","item2"] (THREAD only),"hook":"first line","claims_used":[{"statement":"...","claimType":"FACT|OPINION|INFERENCE|SPECULATION","sourceUrl":"...","evidence":"...","confidence":0.0-1.0}]}`;
}

export function criticPrompt(critic: string, body: string, extra: string): string {
  const lenses: Record<string, string> = {
    originality: "Is this genuinely original — or a near-duplicate of obvious takes? Flag recycled angles and clichés.",
    factuality: "Check every factual statement. Flag unsupported claims, fabricated-sounding statistics, mislabeled opinions.",
    voice: "Would the voice profile's owner plausibly have written this? Flag tone drift, personality loss, generic phrasing.",
    anti_slop: "Is there an actual reason for a human to publish this? Flag AI slop: fake enthusiasm, forced CTAs, filler, engagement bait, template structure.",
    platform_fit: "Does the structure fit the platform's reading behavior (hooks, pacing, thread continuity)?",
    hook: "Does the first line earn the second line? Flag weak hooks, throat-clearing, clickbait without substance.",
    coherence: "Does the argument hold together? Flag non sequiturs, buried ledes, confusing structure.",
    editorial_value: "Would a thoughtful reader learn or feel something? Flag content that merely exists.",
    repetition: "Compare with recent published content: flag repeated angles, hooks, opinions, examples.",
    engagement_potential: "Honestly assess whether the specific audience would engage — without rewarding bait.",
  };
  return `You are the ${critic} critic. ${lenses[critic] ?? "Judge quality."}

Content under review:
"""
${body}
"""
${extra}

Judge only — you do NOT rewrite, you do NOT decide publication. Evidence must quote the content.

${JSON_ONLY}
Schema: {"verdict":"PASS|WARN|FAIL","score":0.0-1.0,"evidence":["specific quotes or observations with reasons"]}`;
}

export function analyticsSummaryPrompt(stats: string): string {
  return `You are the analytics desk. Given publication metrics, write a factual summary.
Do NOT invent metrics. Do NOT silently change strategy. Only describe and suggest.

Metrics:
${stats}

${JSON_ONLY}
Schema: {"summary":"3-5 factual sentences","observations":["..."],"suggestions":["max 3, each with a reason"]}`;
}
