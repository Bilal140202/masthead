/**
 * ANTI-SLOP ENGINE (§30) — deterministic first layer.
 * Rejects generic AI introductions, fake enthusiasm, forced CTAs, engagement
 * bait, hashtag/emoji spam and corporate filler. Phrase rules are only the FIRST
 * layer: the LLM critic provides the semantic judgment ("would a human actually
 * publish this?") and application code makes the final call.
 */

export interface SlopSignal {
  code: string;
  weight: number; // 0..1 severity
  message: string;
}

const PATTERNS: Array<{ re: RegExp; code: string; weight: number; message: string }> = [
  { re: /\bin today'?s (fast[- ]paced|digital|ever[- ]changing|modern)\b/i, code: "GENERIC_INTRO", weight: 0.9, message: "Generic AI-style introduction." },
  { re: /\b(let'?s dive (in|deep)|dive into)\b/i, code: "GENERIC_INTRO", weight: 0.7, message: "'Let's dive in' filler." },
  { re: /\bit'?s not just .{3,40}[;,] it'?s\b/i, code: "CLICHED_FRAME", weight: 0.8, message: "'It's not just X, it's Y' cliché." },
  { re: /\b(game[- ]?changer|revolutioniz\w+|paradigm shift)\b/i, code: "HYPE_WORD", weight: 0.7, message: "Unsubstantiated hype word." },
  { re: /\b(delve|tapestry|beacon of|testament to)\b/i, code: "AI_TELL", weight: 0.8, message: "Known LLM tell-word." },
  { re: /\b(unlock|unleash|elevate) (your|the) \b/i, code: "MARKETING_FILLER", weight: 0.6, message: "Marketing filler verb." },
  { re: /\b(follow me|like and (subscribe|follow)|comment below|drop a|hit that|smash that)\b/i, code: "FORCED_CTA", weight: 0.9, message: "Forced call-to-action." },
  { re: /\bagree\?|thoughts\?\s*$|\bhot take\b/i, code: "ENGAGEMENT_BAIT", weight: 0.6, message: "Engagement bait." },
  { re: /\b(in conclusion|to sum(mary| up)|as an ai)\b/i, code: "MEANINGLESS_CLOSE", weight: 0.8, message: "Meaningless conclusion or AI self-reference." },
  { re: /\b(synerg\w+|leverage synergies|circle back|move the needle)\b/i, code: "CORPORATE_FILLER", weight: 0.6, message: "Corporate filler." },
  { re: /(\b\w+\b)(\s+\1){2,}/i, code: "REPETITION", weight: 0.5, message: "Repetitive phrasing." },
];

const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;
const EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu;

export function analyzeSlop(text: string): { verdict: "PASS" | "WARN" | "FAIL"; score: number; signals: SlopSignal[] } {
  const signals: SlopSignal[] = [];

  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) signals.push({ code: p.code, weight: p.weight, message: p.message });
  }

  const hashtags = text.match(HASHTAG_RE) ?? [];
  if (hashtags.length >= 3) {
    signals.push({
      code: "HASHTAG_SPAM",
      weight: 0.7,
      message: `${hashtags.length} hashtags — maximum 2 with a real reason.`,
    });
  }

  const emojis = text.match(EMOJI_RE) ?? [];
  if (emojis.length >= 3) {
    signals.push({
      code: "EMOJI_SPAM",
      weight: 0.7,
      message: `${emojis.length} emojis — decorative emoji spam.`,
    });
  }

  // Specificity check: a human reason to publish requires at least one concrete
  // artifact — a number, a URL, a quoted term, or substantive length.
  const hasNumber = /\d/.test(text);
  const hasUrl = /https?:\/\//.test(text);
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  if (!hasNumber && !hasUrl && wordCount < 40) {
    signals.push({
      code: "NO_SPECIFICITY",
      weight: 0.6,
      message: "No concrete number, source or substance — no reason for a human to publish this.",
    });
  }

  const score = Math.min(1, signals.reduce((acc, s) => acc + s.weight, 0) / 2);
  const verdict = score >= 0.75 ? "FAIL" : score >= 0.35 ? "WARN" : "PASS";
  return { verdict, score, signals };
}
