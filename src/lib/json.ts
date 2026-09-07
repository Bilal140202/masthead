/**
 * JSON helpers. Schema stores JSON-ish fields as String (SQLite demo + PostgreSQL
 * prod share identical shapes), so serialization is centralized here.
 */

export function toJson(value: unknown, fallback = "{}"): string {
  if (value === null || value === undefined) return fallback;
  try {
    return JSON.stringify(value);
  } catch {
    return fallback;
  }
}

export function fromJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
