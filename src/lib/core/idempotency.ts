/**
 * PUBLICATION IDEMPOTENCY (§20) — release-blocking reliability requirement.
 *
 * Every publication carries a deterministic key: post_id + version_id + platform.
 * The key is enforced by a UNIQUE constraint in PostgreSQL AND re-checked inside
 * the publish job before any provider call.
 */
import type { Platform } from "./validators";

export function idempotencyKey(
  postId: string,
  versionId: string,
  platform: Platform,
): string {
  return `${postId}:${versionId}:${platform}`;
}

export interface ExistingPublication {
  id: string;
  platform: string;
  externalUrl: string;
}

export type IdempotencyCheck =
  | { duplicate: false }
  | { duplicate: true; publication: ExistingPublication };

/** Check must run immediately before publishing. DB unique constraint is the backstop. */
export function checkIdempotency(
  existing: ExistingPublication | null | undefined,
): IdempotencyCheck {
  if (existing && existing.id) return { duplicate: true, publication: existing };
  return { duplicate: false };
}
