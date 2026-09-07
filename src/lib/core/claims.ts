/**
 * CLAIM LEDGER (§27) — factual claims must be traceable.
 * NEVER fabricate facts, sources, statistics, quotes or experiences.
 */

export const CLAIM_TYPES = [
  "FACT",
  "OPINION",
  "INFERENCE",
  "SPECULATION",
  "PERSONAL_EXPERIENCE",
] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "CORROBORATED",
  "CONTRADICTED",
  "RETRACTED",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface LedgerClaim {
  statement: string;
  claimType: ClaimType;
  sourceUrl?: string;
  evidence?: string;
  confidence?: number;
}

export interface ClaimCheckResult {
  ok: boolean;
  problems: string[];
}

/**
 * A post may only carry FACT-typed claims when each has a source URL and evidence.
 * OPINION / INFERENCE / SPECULATION must be clearly labeled as such by the writer
 * (enforced in prompts); PERSONAL_EXPERIENCE claims are rejected outright for
 * AI-generated content — the installation has no lived experiences to draw from.
 */
export function checkClaims(claims: LedgerClaim[]): ClaimCheckResult {
  const problems: string[] = [];

  for (const [i, claim] of claims.entries()) {
    if (!claim.statement || claim.statement.trim().length < 8) {
      problems.push(`Claim ${i + 1}: statement too short or missing.`);
      continue;
    }
    if (claim.claimType === "PERSONAL_EXPERIENCE") {
      problems.push(
        `Claim ${i + 1}: PERSONAL_EXPERIENCE claims are not allowed in AI-generated content (fabrication guard).`,
      );
      continue;
    }
    if (claim.claimType === "FACT") {
      if (!claim.sourceUrl || !/^https?:\/\//.test(claim.sourceUrl)) {
        problems.push(`Claim ${i + 1}: FACT requires a source URL ("${claim.statement.slice(0, 60)}…").`);
      }
      if (!claim.evidence || claim.evidence.trim().length < 12) {
        problems.push(`Claim ${i + 1}: FACT requires evidence notes.`);
      }
    }
    if (claim.confidence !== undefined && (claim.confidence < 0 || claim.confidence > 1)) {
      problems.push(`Claim ${i + 1}: confidence must be within [0,1].`);
    }
  }

  return { ok: problems.length === 0, problems };
}
