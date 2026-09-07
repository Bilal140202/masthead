/**
 * scripts/admin-create.ts — CLI admin bootstrap (alternative to /setup).
 * Initial credentials are NEVER baked into images (§16): run this ONCE on your
 * own server:  docker compose exec web npx tsx scripts/admin-create.ts
 */
import { db } from "@/lib/db";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";

async function main() {
  const email = process.argv[2];
  const password = process.argv[3];

  if (!email || !password) {
    console.error("Usage: npx tsx scripts/admin-create.ts <email> <password>");
    process.exit(1);
  }
  const strength = validatePasswordStrength(password);
  if (!strength.ok) {
    console.error(`Weak password: ${strength.message}`);
    process.exit(1);
  }

  const existing = await db.user.count();
  if (existing > 0) {
    console.error("Admin(s) already exist — use the dashboard or /setup instead.");
    process.exit(1);
  }

  const user = await db.user.create({
    data: { email: email.toLowerCase(), passwordHash: await hashPassword(password), role: "admin" },
  });
  console.log(`✅ Admin created: ${user.email} (id ${user.id})`);
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
