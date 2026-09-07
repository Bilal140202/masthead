/**
 * QUALITY DECISION POLICY (§31)
 * LLM critics provide evidence; THIS code makes the final policy decision.
 */

export interface CriticVerdict {
  critic: string;
  verdict: "PASS" | "WARN" | "FAIL";
  score: number; // 0..1
  evidence: string[];
}

export interface DecisionInput {
  evaluations: CriticVerdict[];
  revisionRound: number;
  maxRounds: number;
}

export type Decision = "QUALITY_PASSED" | "REVISING" | "REJECTED";

export interface DecisionResult {
  decision: Decision;
  failingCritics: string[];
  summary: string;
}

const REQUIRED_CRITICS = [
  "originality",
  "factuality",
  "voice",
  "anti_slop",
  "platform_fit",
  "hook",
  "coherence",
  "editorial_value",
] as const;

export function decideQuality(input: DecisionInput): DecisionResult {
  const byName = new Map(input.evaluations.map((e) => [e.critic, e]));

  // Missing critics are treated as FAIL (fail-closed, §43).
  const missing = REQUIRED_CRITICS.filter((c) => !byName.has(c));
  if (missing.length > 0) {
    return {
      decision: input.revisionRound >= input.maxRounds ? "REJECTED" : "REVISING",
      failingCritics: missing.map((m) => `${m} (missing)`),
      summary: "Critic panel incomplete — failing closed.",
    };
  }

  const failing = input.evaluations.filter((e) => e.verdict === "FAIL");

  if (failing.length === 0) {
    const warned = input.evaluations.filter((e) => e.verdict === "WARN");
    return {
      decision: "QUALITY_PASSED",
      failingCritics: [],
      summary:
        warned.length > 0
          ? `Passed with warnings: ${warned.map((w) => w.critic).join(", ")}.`
          : "Passed all critics.",
    };
  }

  if (input.revisionRound >= input.maxRounds) {
    return {
      decision: "REJECTED",
      failingCritics: failing.map((f) => f.critic),
      summary: `Quality still failing after ${input.maxRounds} rounds: ${failing.map((f) => f.critic).join(", ")}.`,
    };
  }

  return {
    decision: "REVISING",
    failingCritics: failing.map((f) => f.critic),
    summary: `Round ${input.revisionRound}: failing ${failing.map((f) => f.critic).join(", ")}.`,
  };
}
