import { describe, it, expect } from "vitest";
import { checkIdempotency, idempotencyKey } from "@/lib/core/idempotency";

describe("publication idempotency (§20)", () => {
  it("builds deterministic keys from post + version + platform", () => {
    expect(idempotencyKey("p1", "v2", "X")).toBe("p1:v2:X");
    expect(idempotencyKey("p1", "v2", "X")).toBe(idempotencyKey("p1", "v2", "X"));
    expect(idempotencyKey("p1", "v2", "X")).not.toBe(idempotencyKey("p1", "v3", "X"));
    expect(idempotencyKey("p1", "v2", "X")).not.toBe(idempotencyKey("p2", "v2", "X"));
    expect(idempotencyKey("p1", "v2", "THREADS")).not.toBe(idempotencyKey("p1", "v2", "X"));
  });

  it("stops when a publication already exists", () => {
    const r = checkIdempotency({ id: "pub1", platform: "X", externalUrl: "https://x.com/x/status/1" });
    expect(r.duplicate).toBe(true);
  });

  it("proceeds when nothing exists", () => {
    expect(checkIdempotency(null).duplicate).toBe(false);
    expect(checkIdempotency(undefined).duplicate).toBe(false);
  });
});
