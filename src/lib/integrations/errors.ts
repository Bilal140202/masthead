/**
 * Error classification (§23): RETRYABLE | NON_RETRYABLE | USER_ACTION_REQUIRED.
 * Bounded exponential backoff — never retry indefinitely.
 */

export type ErrorClass = "RETRYABLE" | "NON_RETRYABLE" | "USER_ACTION_REQUIRED";

export class ClassifiedError extends Error {
  constructor(
    message: string,
    public readonly kind: ErrorClass,
    public readonly retryAfterMs?: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ClassifiedError";
  }
}

export function classifyHttpError(status: number, body?: string): ClassifiedError {
  if (status === 401 || status === 403)
    return new ClassifiedError(
      `Authentication failed (${status}). Check the provider API key.`,
      "USER_ACTION_REQUIRED",
    );
  if (status === 404)
    return new ClassifiedError(
      `Endpoint or model not found (404). Verify the configured model/URL.`,
      "USER_ACTION_REQUIRED",
    );
  if (status === 422 || status === 400)
    return new ClassifiedError(
      `Provider rejected the request (${status}).${body ? ` Details: ${body.slice(0, 300)}` : ""}`,
      "NON_RETRYABLE",
    );
  if (status === 429)
    return new ClassifiedError(`Rate limited (429).`, "RETRYABLE");
  if (status >= 500)
    return new ClassifiedError(`Provider error (${status}).`, "RETRYABLE");
  return new ClassifiedError(`Unexpected HTTP ${status}.`, "RETRYABLE");
}

/** Bounded exponential backoff with jitter. attempt starts at 1. */
export function backoffMs(attempt: number, baseMs = 1000, capMs = 60_000): number {
  const exp = Math.min(capMs, baseMs * Math.pow(2, Math.min(attempt - 1, 10)));
  const jitter = Math.random() * 0.3 * exp;
  return Math.min(capMs, Math.floor(exp + jitter));
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
