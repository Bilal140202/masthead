/**
 * CONTENT STATE MACHINE (§17)
 *
 * ABSOLUTE RULES:
 *  - Every legal transition is declared here. Anything else throws.
 *  - LLM output can NEVER drive transitions; only pipeline code calls `transition()`.
 *  - Approval is version-specific: approving version N does not approve version N+1.
 */

export const POST_STATES = [
  "DISCOVERED",
  "CANDIDATE",
  "RESEARCHED",
  "STRATEGIZED",
  "DRAFTED",
  "QUALITY_REVIEW",
  "REVISING",
  "QUALITY_PASSED",
  "WAITING_APPROVAL",
  "ITERATING",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "REJECTED",
  "CANCELLED",
  "BLOCKED",
  "FAILED",
] as const;

export type PostState = (typeof POST_STATES)[number];

const TRANSITIONS: Record<PostState, PostState[]> = {
  DISCOVERED: ["CANDIDATE", "REJECTED"],
  CANDIDATE: ["RESEARCHED", "REJECTED"],
  RESEARCHED: ["STRATEGIZED", "REJECTED"],
  STRATEGIZED: ["DRAFTED", "REJECTED", "CANCELLED"],
  DRAFTED: ["QUALITY_REVIEW", "REJECTED"],
  QUALITY_REVIEW: ["REVISING", "QUALITY_PASSED", "FAILED"],
  REVISING: ["DRAFTED", "FAILED"],
  QUALITY_PASSED: ["WAITING_APPROVAL", "FAILED"],
  WAITING_APPROVAL: ["APPROVED", "ITERATING", "REJECTED"],
  ITERATING: ["DRAFTED", "CANCELLED"],
  APPROVED: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["PUBLISHING", "CANCELLED", "BLOCKED"],
  PUBLISHING: ["PUBLISHED", "FAILED", "BLOCKED"],
  PUBLISHED: [],
  REJECTED: [],
  CANCELLED: [],
  BLOCKED: ["SCHEDULED"], // only via explicit operator unblock
  FAILED: ["SCHEDULED"], // only via explicit operator retry
};

export class IllegalTransitionError extends Error {
  constructor(
    public readonly postId: string,
    public readonly from: PostState,
    public readonly to: PostState,
  ) {
    super(`Illegal state transition for post ${postId}: ${from} → ${to}`);
    this.name = "IllegalTransitionError";
  }
}

export function canTransition(from: PostState, to: PostState): boolean {
  const allowed = TRANSITIONS[from];
  return Boolean(allowed?.includes(to));
}

export function allowedTransitions(from: PostState): PostState[] {
  return [...(TRANSITIONS[from] ?? [])];
}

export function assertTransition(from: PostState, to: PostState): void {
  if (!canTransition(from, to)) throw new IllegalTransitionError("unknown", from, to);
}

export function isTerminalState(state: PostState): boolean {
  return allowedTransitions(state).length === 0;
}

/** States from which a human can approve the CURRENT version. */
export function isApprovable(state: PostState): boolean {
  return state === "WAITING_APPROVAL";
}

/** Guard for approval actions (§18): state AND version must both match. */
export interface ApprovalGuardInput {
  postStatus: PostState;
  postCurrentVersionId: string | null;
  requestedVersionId: string;
}

export type ApprovalGuardResult = { ok: true } | { ok: false; reason: string };

export function checkApprovalGuard(input: ApprovalGuardInput): ApprovalGuardResult {
  if (!isApprovable(input.postStatus)) {
    return { ok: false, reason: `Post is ${input.postStatus}; approval requires WAITING_APPROVAL.` };
  }
  if (!input.postCurrentVersionId || input.postCurrentVersionId !== input.requestedVersionId) {
    return {
      ok: false,
      reason:
        "Stale approval: this version is not the current version. Re-review the latest version.",
    };
  }
  return { ok: true };
}
