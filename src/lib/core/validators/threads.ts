/**
 * DETERMINISTIC THREADS (Meta) VALIDATION (§33, §34)
 * Threads single posts are limited to 500 characters; threads are ordered replies.
 */

export const THREADS_LIMITS = {
  maxChars: 500,
  maxThreadItems: 25,
} as const;

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  length: number;
  issues: ValidationIssue[];
}

function validateSingleItem(text: string): ValidationResult {
  const issues: ValidationIssue[] = [];
  const len = [...text].length; // count code points, not UTF-16 units
  if (len > THREADS_LIMITS.maxChars) {
    issues.push({
      code: "TOO_LONG",
      message: `Post is ${len} characters (limit ${THREADS_LIMITS.maxChars}).`,
    });
  }
  if (text.trim().length === 0) {
    issues.push({ code: "EMPTY", message: "Post body is empty." });
  }
  return { valid: issues.length === 0, length: len, issues };
}

export function validateThreads(
  text: string,
  isThread: boolean,
  threadItems: string[],
): ValidationResult {
  if (!isThread) return validateSingleItem(text);

  const issues: ValidationIssue[] = [];
  const itemResults = threadItems.map(validateSingleItem);

  if (threadItems.length === 0) {
    issues.push({ code: "EMPTY_THREAD", message: "Thread has no items." });
  }
  if (threadItems.length > THREADS_LIMITS.maxThreadItems) {
    issues.push({
      code: "THREAD_TOO_LONG",
      message: `Thread has ${threadItems.length} items (limit ${THREADS_LIMITS.maxThreadItems}).`,
    });
  }

  return {
    valid: issues.length === 0 && itemResults.every((r) => r.valid),
    length: itemResults.reduce((acc, r) => acc + r.length, 0),
    issues: [
      ...issues,
      ...itemResults.flatMap((r) => r.issues.map((i) => ({ ...i, message: `Item: ${i.message}` }))),
    ],
  };
}
