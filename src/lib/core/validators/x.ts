/**
 * DETERMINISTIC X (Twitter) VALIDATION (§32, §34)
 * LLMs are never trusted to count characters. This module is the only authority.
 *
 * Character accounting follows the documented X weighted-range model:
 *  - URLs count as 23 characters (t.co) regardless of true length
 *  - CJK / Hangul / emoji ranges count 2
 *  - everything else counts 1
 */

export const X_LIMITS = {
  maxWeightedChars: 280,
  urlWeight: 23,
  maxThreadItems: 25,
  minHookChars: 8,
} as const;

const CJK_RANGES: Array<[number, number]> = [
  [0x1100, 0x11ff], // Hangul Jamo
  [0x2e80, 0x303e], // CJK Radicals, Kangxi, CJK Symbols
  [0x3041, 0x33ff], // Hiragana, Katakana, CJK compat
  [0x3400, 0x4dbf], // CJK Ext A
  [0x4e00, 0x9fff], // CJK Unified
  [0xa000, 0xa4cf], // Yi
  [0xac00, 0xd7a3], // Hangul Syllables
  [0xf900, 0xfaff], // CJK Compat Ideographs
  [0xfe30, 0xfe4f], // CJK Compat Forms
  [0xff00, 0xff60], // Fullwidth Forms
  [0xffe0, 0xffe6],
  [0x1f300, 0x1f64f], // emoji blocks
  [0x1f900, 0x1f9ff],
  [0x20000, 0x3fffd], // CJK Ext B+
];

function isDoubleWidth(cp: number): boolean {
  return CJK_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
}

const URL_RE = /https?:\/\/\S+/g;

export function weightedLength(text: string): number {
  let total = 0;
  const withoutUrls = text.replace(URL_RE, () => {
    total += X_LIMITS.urlWeight;
    return "";
  });
  for (const ch of withoutUrls) {
    const cp = ch.codePointAt(0) ?? 0;
    total += isDoubleWidth(cp) ? 2 : 1;
  }
  return total;
}

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  weightedLength: number;
  issues: ValidationIssue[];
}

export function validateXSingle(text: string): ValidationResult {
  const issues: ValidationIssue[] = [];
  const weighted = weightedLength(text);

  if (weighted > X_LIMITS.maxWeightedChars) {
    issues.push({
      code: "TOO_LONG",
      message: `Post is ${weighted} weighted characters (limit ${X_LIMITS.maxWeightedChars}).`,
    });
  }
  if (text.trim().length === 0) {
    issues.push({ code: "EMPTY", message: "Post body is empty." });
  }
  return { valid: issues.length === 0, weightedLength: weighted, issues };
}

/** Thread-level validation: every item individually + thread-level rules. */
export function validateXThread(
  items: string[],
): ValidationResult & { itemResults: ValidationResult[] } {
  const itemResults = items.map(validateXSingle);
  const issues: ValidationIssue[] = [];

  if (items.length === 0) {
    issues.push({ code: "EMPTY_THREAD", message: "Thread has no items." });
  }
  if (items.length > X_LIMITS.maxThreadItems) {
    issues.push({
      code: "THREAD_TOO_LONG",
      message: `Thread has ${items.length} items (limit ${X_LIMITS.maxThreadItems}).`,
    });
  }
  items.forEach((item, i) => {
    if (item.trim().length === 0) {
      issues.push({ code: "EMPTY_ITEM", message: `Thread item ${i + 1} is empty.` });
    }
  });
  if (items.length >= 2 && items[items.length - 1].trim().length < X_LIMITS.minHookChars) {
    issues.push({
      code: "WEAK_CLOSER",
      message: "Final thread item is too short to stand alone.",
    });
  }

  const weighted = itemResults.reduce((acc, r) => acc + r.weightedLength, 0);
  return {
    valid: issues.length === 0 && itemResults.every((r) => r.valid),
    weightedLength: weighted,
    issues: [
      ...issues,
      ...itemResults.flatMap((r) => r.issues.map((i) => ({ ...i, message: `Item: ${i.message}` }))),
    ],
    itemResults,
  };
}

export function validateX(
  text: string,
  isThread: boolean,
  threadItems: string[],
): ValidationResult {
  return isThread ? validateXThread(threadItems) : validateXSingle(text);
}
