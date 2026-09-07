import { describe, it, expect } from "vitest";
import { checkClaims } from "@/lib/core/claims";
import { decideQuality, type CriticVerdict } from "@/lib/core/decision";

describe("claim ledger (§27)", () => {
  it("rejects FACT claims without sources", () => {
    const r = checkClaims([{ statement: "Adoption grew 300% in 2025", claimType: "FACT" }]);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/source URL/);
  });

  it("rejects fabricated personal experience in AI content", () => {
    const r = checkClaims([
      { statement: "I spent ten years running infrastructure teams at scale", claimType: "PERSONAL_EXPERIENCE" },
    ]);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/PERSONAL_EXPERIENCE/);
  });

  it("accepts well-sourced facts and labeled opinions", () => {
    const r = checkClaims([
      {
        statement: "The endpoint shipped in March 2026",
        claimType: "FACT",
        sourceUrl: "https://example.com/changelog",
        evidence: "Changelog entry dated 2026-03-14",
        confidence: 0.9,
      },
      { statement: "This changes pricing power for small vendors", claimType: "OPINION" },
    ]);
    expect(r.ok).toBe(true);
  });

  it("rejects too-short statements and out-of-range confidence", () => {
    const r = checkClaims([
      { statement: "hi", claimType: "OPINION" },
      { statement: "A valid opinion statement here", claimType: "OPINION", confidence: 1.5 },
    ]);
    expect(r.ok).toBe(false);
  });
});

describe("quality decision policy (§31) — code decides, fail-closed", () => {
  const pass = (critic: string): CriticVerdict => ({ critic, verdict: "PASS", score: 1, evidence: [] });

  it("fails closed when critics are missing", () => {
    const r = decideQuality({
      evaluations: [pass("originality"), pass("factuality")],
      revisionRound: 0,
      maxRounds: 5,
    });
    expect(r.decision).toBe("REVISING");
    expect(r.failingCritics.some((c) => c.includes("missing"))).toBe(true);
  });

  it("passes when all required critics pass", () => {
    const critics = [
      "originality", "factuality", "voice", "anti_slop",
      "platform_fit", "hook", "coherence", "editorial_value",
    ];
    const r = decideQuality({ evaluations: critics.map(pass), revisionRound: 0, maxRounds: 5 });
    expect(r.decision).toBe("QUALITY_PASSED");
  });

  it("sends failing content to revision before the limit", () => {
    const critics = [
      "originality", "factuality", "voice",
      "platform_fit", "hook", "coherence", "editorial_value",
    ].map(pass);
    critics.push({ critic: "anti_slop", verdict: "FAIL", score: 0, evidence: ["slop"] });
    const r = decideQuality({ evaluations: critics, revisionRound: 1, maxRounds: 5 });
    expect(r.decision).toBe("REVISING");
    expect(r.failingCritics).toEqual(["anti_slop"]);
  });

  it("REJECTS after the bounded revision budget is exhausted", () => {
    const critics = [
      "originality", "factuality", "voice",
      "platform_fit", "hook", "coherence", "editorial_value",
    ].map(pass);
    critics.push({ critic: "anti_slop", verdict: "FAIL", score: 0, evidence: ["slop"] });
    const r = decideQuality({ evaluations: critics, revisionRound: 5, maxRounds: 5 });
    expect(r.decision).toBe("REJECTED");
  });
});
