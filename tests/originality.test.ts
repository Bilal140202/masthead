import { describe, it, expect } from "vitest";
import { checkOriginality, jaccard } from "@/lib/core/originality";

const HISTORY = [
  { id: "h1", body: "Latency dropped 3x on the new endpoint. Benchmarks barely moved but products feel faster. Speed is the upgrade users notice most.", hook: "Everyone assumed the upgrade was intelligence." },
  { id: "h2", body: "Small models with tight prompts now beat giant models with vague prompts. The future is narrow and fast.", hook: "Bigger is not better anymore." },
];

describe("originality engine (§28)", () => {
  it("detects near-duplicates of previous content", () => {
    const r = checkOriginality(
      { body: "Latency dropped 3x on the new endpoint. Benchmarks barely moved but products feel faster. Speed is the upgrade users notice most." },
      HISTORY,
    );
    expect(r.original).toBe(false);
    expect(r.reasons[0]).toMatch(/Near-duplicate/);
  });

  it("detects exact hook reuse", () => {
    const r = checkOriginality(
      { body: "A completely different body of text with new ideas and plenty of specifics, numbers like 42 and details.", hook: "Everyone assumed the upgrade was intelligence." },
      HISTORY,
    );
    expect(r.original).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/hook/i);
  });

  it("accepts genuinely new angles", () => {
    const r = checkOriginality(
      {
        body: "The real bottleneck in research automation is not model quality — it is source hygiene. 80% of failures traced back to unsourced claims, not bad writing.",
        hook: "We debugged 200 failed drafts.",
      },
      HISTORY,
    );
    expect(r.original).toBe(true);
  });

  it("scores identical text as maximum similarity", () => {
    expect(jaccard("same text", "same text")).toBe(1);
  });
});
