import { describe, it, expect } from "vitest";
import {
  POST_STATES,
  assertTransition,
  canTransition,
  checkApprovalGuard,
  isApprovable,
  isTerminalState,
} from "@/lib/core/state-machine";

describe("content state machine (§17)", () => {
  it("defines every declared state", () => {
    expect(POST_STATES).toHaveLength(18);
  });

  it("follows the happy path", () => {
    const path: Array<[string, string]> = [
      ["DISCOVERED", "CANDIDATE"],
      ["CANDIDATE", "RESEARCHED"],
      ["RESEARCHED", "STRATEGIZED"],
      ["STRATEGIZED", "DRAFTED"],
      ["DRAFTED", "QUALITY_REVIEW"],
      ["QUALITY_REVIEW", "QUALITY_PASSED"],
      ["QUALITY_PASSED", "WAITING_APPROVAL"],
      ["WAITING_APPROVAL", "APPROVED"],
      ["APPROVED", "SCHEDULED"],
      ["SCHEDULED", "PUBLISHING"],
      ["PUBLISHING", "PUBLISHED"],
    ];
    for (const [from, to] of path) expect(canTransition(from as never, to as never)).toBe(true);
  });

  it("rejects arbitrary transitions", () => {
    expect(canTransition("DRAFTED", "PUBLISHED")).toBe(false);
    expect(canTransition("WAITING_APPROVAL", "PUBLISHING")).toBe(false);
    expect(canTransition("PUBLISHED", "DRAFTED")).toBe(false);
    expect(() => assertTransition("CANDIDATE", "PUBLISHED")).toThrow(/Illegal state transition/);
  });

  it("allows the revision loop but bounds nothing implicitly", () => {
    expect(canTransition("QUALITY_REVIEW", "REVISING")).toBe(true);
    expect(canTransition("REVISING", "DRAFTED")).toBe(true);
    expect(canTransition("WAITING_APPROVAL", "ITERATING")).toBe(true);
    expect(canTransition("ITERATING", "DRAFTED")).toBe(true);
  });

  it("allows operator recovery from BLOCKED/FAILED only to SCHEDULED", () => {
    expect(canTransition("BLOCKED", "SCHEDULED")).toBe(true);
    expect(canTransition("FAILED", "SCHEDULED")).toBe(true);
    expect(canTransition("BLOCKED", "PUBLISHING")).toBe(false);
    expect(canTransition("FAILED", "PUBLISHED")).toBe(false);
  });

  it("treats PUBLISHED / REJECTED / CANCELLED as terminal", () => {
    expect(isTerminalState("PUBLISHED")).toBe(true);
    expect(isTerminalState("REJECTED")).toBe(true);
    expect(isTerminalState("CANCELLED")).toBe(true);
    expect(isTerminalState("SCHEDULED")).toBe(false);
  });

  it("gates approval on WAITING_APPROVAL only", () => {
    expect(isApprovable("WAITING_APPROVAL")).toBe(true);
    expect(isApprovable("QUALITY_PASSED")).toBe(false);
    expect(isApprovable("APPROVED")).toBe(false);
  });
});

describe("version-specific approval guard (§18)", () => {
  it("accepts approval of the current version in WAITING_APPROVAL", () => {
    expect(
      checkApprovalGuard({ postStatus: "WAITING_APPROVAL", postCurrentVersionId: "v5", requestedVersionId: "v5" }).ok,
    ).toBe(true);
  });

  it("REFUSES approval of a stale version (v4 approved ≠ v5 approved)", () => {
    const r = checkApprovalGuard({ postStatus: "WAITING_APPROVAL", postCurrentVersionId: "v5", requestedVersionId: "v4" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/stale/i);
  });

  it("refuses approval in the wrong state", () => {
    const r = checkApprovalGuard({ postStatus: "DRAFTED", postCurrentVersionId: "v1", requestedVersionId: "v1" });
    expect(r.ok).toBe(false);
  });

  it("refuses approval when no current version exists", () => {
    expect(checkApprovalGuard({ postStatus: "WAITING_APPROVAL", postCurrentVersionId: null, requestedVersionId: "v1" }).ok).toBe(false);
  });
});
