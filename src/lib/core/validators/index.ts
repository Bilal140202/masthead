/**
 * Platform registry (§34): platform capabilities live HERE, never in prompts.
 */
import { validateX, X_LIMITS } from "./x";
import { validateThreads, THREADS_LIMITS } from "./threads";

export const PLATFORMS = ["X", "THREADS"] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface PlatformCapability {
  id: Platform;
  label: string;
  maxChars: number;
  supportsThreads: boolean;
  validate(
    text: string,
    isThread: boolean,
    threadItems: string[],
  ): {
    valid: boolean;
    issues: Array<{ code: string; message: string }>;
  };
}

export const PLATFORM_CAPABILITIES: Record<Platform, PlatformCapability> = {
  X: {
    id: "X",
    label: "X (Twitter)",
    maxChars: X_LIMITS.maxWeightedChars,
    supportsThreads: true,
    validate: (text, isThread, items) => {
      const r = validateX(text, isThread, items);
      return { valid: r.valid, issues: r.issues };
    },
  },
  THREADS: {
    id: "THREADS",
    label: "Threads",
    maxChars: THREADS_LIMITS.maxChars,
    supportsThreads: true,
    validate: (text, isThread, items) => {
      const r = validateThreads(text, isThread, items);
      return { valid: r.valid, issues: r.issues };
    },
  },
};

export function isPlatform(p: string): p is Platform {
  return (PLATFORMS as readonly string[]).includes(p);
}

/** Validate a platform variant payload. Throws only on unknown platform (programming error). */
export function validateVariant(
  platform: string,
  body: string,
  isThread: boolean,
  threadItems: string[],
) {
  if (!isPlatform(platform)) throw new Error(`Unknown platform: ${platform}`);
  return PLATFORM_CAPABILITIES[platform].validate(body, isThread, threadItems);
}
