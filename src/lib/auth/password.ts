/**
 * AUTH (§16) — secure password hashing (bcrypt), DB-backed revocable sessions,
 * brute-force protection. Initial admin credentials are NEVER baked into
 * images: the first-run /setup flow (or `bun run admin:create`) creates them.
 */
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";

const ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateSessionToken(): string {
  return randomBytes(48).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function validatePasswordStrength(password: string): { ok: boolean; message: string } {
  if (password.length < 10) return { ok: false, message: "Password must be at least 10 characters." };
  if (!/[a-z]/.test(password) || !/[A-Z0-9]/.test(password)) {
    return { ok: false, message: "Use a mix of upper/lowercase letters and numbers." };
  }
  return { ok: true, message: "" };
}
