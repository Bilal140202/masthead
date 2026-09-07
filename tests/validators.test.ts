import { describe, it, expect } from "vitest";
import { validateXSingle, validateXThread, weightedLength, X_LIMITS } from "@/lib/core/validators/x";
import { validateThreads, THREADS_LIMITS } from "@/lib/core/validators/threads";
import { validateVariant } from "@/lib/core/validators";

describe("X deterministic validation (§32, §34)", () => {
  it("counts URLs as 23 weighted characters regardless of length", () => {
    const short = "look https://x.com/a";
    const long = "look https://example.com/some/very/long/path/that/would/be/huge";
    expect(weightedLength(short)).toBe(weightedLength(long));
    expect(weightedLength(long) - weightedLength("look ")).toBe(X_LIMITS.urlWeight);
  });

  it("counts CJK characters as double width", () => {
    expect(weightedLength("hello")).toBe(5);
    expect(weightedLength("你好")).toBe(4);
    expect(weightedLength("a你好")).toBe(5);
  });

  it("accepts a 280-weighted post and rejects 281", () => {
    const ok = "a".repeat(280);
    const tooLong = "a".repeat(281);
    expect(validateXSingle(ok).valid).toBe(true);
    expect(validateXSingle(tooLong).issues[0].code).toBe("TOO_LONG");
  });

  it("accepts 280 weighted chars + a URL (URL counts 23, not its true length)", () => {
    const text = "https://example.com/what/a/day/this/has/been/for/everyone " + "b".repeat(256);
    expect(weightedLength(text)).toBe(X_LIMITS.maxWeightedChars);
    expect(validateXSingle(text).valid).toBe(true);
  });

  it("enforces thread-level rules: empty items, count limit, weak closer", () => {
    expect(validateXThread([]).issues.map((i) => i.code)).toContain("EMPTY_THREAD");
    expect(validateXThread(["a".repeat(280), ""]).issues.map((i) => i.code)).toContain("EMPTY_ITEM");
    const big = Array.from({ length: 26 }, () => "x");
    expect(validateXThread(big).issues.map((i) => i.code)).toContain("THREAD_TOO_LONG");
    expect(validateXThread(["ok thread item one", "hi"]).issues.map((i) => i.code)).toContain("WEAK_CLOSER");
  });

  it("validates a good thread end to end", () => {
    const r = validateXThread([
      "Everyone assumes the new models got smarter. The data says something stranger.",
      "Benchmarks barely moved. What moved was latency — 3x faster responses at the same quality.",
      "That changes products more than intelligence does. Speed is a feature people feel.",
    ]);
    expect(r.valid).toBe(true);
  });
});

describe("Threads validation (§33, §34)", () => {
  it("enforces the 500-character limit", () => {
    expect(validateThreads("a".repeat(500), false, []).valid).toBe(true);
    expect(validateThreads("a".repeat(501), false, []).issues[0].code).toBe("TOO_LONG");
  });

  it("validates every thread item", () => {
    const r = validateThreads("", true, ["good", "b".repeat(501)]);
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.message.includes("501"))).toBe(true);
  });

  it("matches documented limits", () => {
    expect(THREADS_LIMITS.maxChars).toBe(500);
  });
});

describe("platform registry (§34)", () => {
  it("routes validation by platform and rejects unknown platforms", () => {
    expect(validateVariant("X", "a".repeat(281), false, []).valid).toBe(false);
    expect(validateVariant("THREADS", "a".repeat(281), false, []).valid).toBe(true); // under 500
    expect(() => validateVariant("FACEBOOK", "hi", false, [])).toThrow(/Unknown platform/);
  });
});
