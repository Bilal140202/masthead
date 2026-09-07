import { describe, it, expect } from "vitest";
import { analyzeSlop } from "@/lib/core/antislop";

describe("anti-slop engine (§30)", () => {
  it("rejects generic AI introductions and forced CTAs", () => {
    const r = analyzeSlop(
      "In today's fast-paced digital world, AI is a game-changer! 🚀 Follow me for more insights! #AI #Tech #Innovation",
    );
    expect(r.verdict).toBe("FAIL");
    expect(r.signals.map((s) => s.code)).toContain("GENERIC_INTRO");
    expect(r.signals.map((s) => s.code)).toContain("FORCED_CTA");
    expect(r.signals.map((s) => s.code)).toContain("HASHTAG_SPAM");
  });

  it("rejects meaningless conclusions and LLM tell-words", () => {
    const r = analyzeSlop(
      "This delve into the technology is a testament to human creativity. In conclusion, the tapestry of innovation continues. " +
        "The system works by processing inputs and producing outputs, and the results speak for themselves in practice.",
    );
    expect(r.verdict === "FAIL" || r.verdict === "WARN").toBe(true);
    expect(r.signals.map((s) => s.code)).toContain("AI_TELL");
  });

  it("flags content with no concrete substance", () => {
    const r = analyzeSlop("I think this technology thing is pretty interesting and worth thinking about more deeply honestly.");
    expect(r.signals.map((s) => s.code)).toContain("NO_SPECIFICITY");
  });

  it("passes specific, human-worthwhile content", () => {
    const r = analyzeSlop(
      "Latency on the new inference endpoint dropped from 900ms to 210ms with zero quality loss. " +
        "The benchmark numbers barely moved — what changed was how the product feels in hand. Speed is the upgrade people actually notice.",
    );
    expect(r.verdict).toBe("PASS");
  });

  it("tolerates up to 2 hashtags and 1 emoji", () => {
    const r = analyzeSlop(
      "Shipped a fix for the queue backlog bug in 34 lines of code. The root cause was a missing lock timeout — workers held jobs forever after a crash. #buildinpublic #dev",
    );
    expect(r.signals.map((s) => s.code)).not.toContain("HASHTAG_SPAM");
    expect(r.verdict).not.toBe("FAIL");
  });
});
