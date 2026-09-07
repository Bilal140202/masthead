/**
 * Brute-force protection (§16): per-IP and per-email attempt tracking with a
 * sliding window, backed by the database (works across replicas).
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";

export interface RateVerdict {
  allowed: boolean;
  retryAfterSec: number;
}

export async function checkLoginRateLimit(ip: string, email: string): Promise<RateVerdict> {
  const cfg = getConfig();
  const since = new Date(Date.now() - cfg.limits.loginWindowMs);

  const [byIp, byEmail] = await Promise.all([
    db.authAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } }),
    db.authAttempt.count({ where: { email, success: false, createdAt: { gte: since } } }),
  ]);

  const limit = cfg.limits.maxLoginAttemptsPerWindow;
  if (byIp >= limit || byEmail >= limit) {
    return { allowed: false, retryAfterSec: Math.ceil(cfg.limits.loginWindowMs / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function recordAttempt(ip: string, email: string, success: boolean): Promise<void> {
  await db.authAttempt.create({ data: { ip, email, success } });
}

/** Housekeeping: prune old attempts (called opportunistically on login). */
export async function pruneAttempts(): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 3_600_000);
  await db.authAttempt.deleteMany({ where: { createdAt: { lt: cutoff } } });
}
