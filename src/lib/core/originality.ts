/**
 * ORIGINALITY ENGINE (§28) — detects exact, near and topical duplicates.
 *
 * Layer 1 (this module, deterministic + testable):
 *   - normalized trigram Jaccard similarity for near-duplicate bodies
 *   - exact hook reuse detection
 *   - repeated-angle detection via token overlap
 * Layer 2 (pipeline): optional embedding cosine similarity when the embedding
 * model is configured. Layer 1 always runs; Layer 2 is additive.
 */

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " url ")
    .replace(/[#@]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(text: string): Set<string> {
  const t = normalize(text).replace(/ /g, "_");
  const set = new Set<string>();
  if (t.length < 3) {
    set.add(t);
    return set;
  }
  for (let i = 0; i <= t.length - 3; i++) set.add(t.slice(i, i + 3));
  return set;
}

export function jaccard(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

export function tokenOverlap(a: string, b: string): number {
  const A = new Set(normalize(a).split(" ").filter((w) => w.length > 3));
  const B = new Set(normalize(b).split(" ").filter((w) => w.length > 3));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export interface OriginalityCandidate {
  id: string;
  body: string;
  hook?: string | null;
  topic?: string | null;
}

export interface OriginalityReport {
  original: boolean;
  maxSimilarity: number;
  duplicateOf?: string;
  reasons: string[];
}

export const DUPLICATE_THRESHOLD = 0.72;
export const TOPIC_REUSE_THRESHOLD = 0.85;

export function checkOriginality(
  candidate: { body: string; hook?: string | null; topic?: string | null },
  history: OriginalityCandidate[],
): OriginalityReport {
  const reasons: string[] = [];
  let maxSim = 0;
  let duplicateOf: string | undefined;

  for (const h of history) {
    const sim = jaccard(candidate.body, h.body);
    if (sim > maxSim) {
      maxSim = sim;
      duplicateOf = h.id;
    }
    if (sim >= DUPLICATE_THRESHOLD) {
      reasons.push(`Near-duplicate of ${h.id} (similarity ${sim.toFixed(2)}).`);
      continue;
    }
    if (candidate.hook && h.hook && normalize(candidate.hook) === normalize(h.hook)) {
      reasons.push(`Reuses the exact hook of ${h.id}.`);
    }
    if (
      candidate.topic &&
      h.topic &&
      tokenOverlap(candidate.topic, h.topic) >= TOPIC_REUSE_THRESHOLD
    ) {
      reasons.push(`Repeats the angle of ${h.id} (topic overlap).`);
    }
  }

  return {
    original: reasons.length === 0,
    maxSimilarity: maxSim,
    duplicateOf,
    reasons,
  };
}
