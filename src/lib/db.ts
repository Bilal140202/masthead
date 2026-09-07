import { PrismaClient } from "@prisma/client";

/**
 * Prisma singleton. In Next.js dev the client is cached on globalThis to avoid
 * connection exhaustion; in worker/scheduler processes a plain singleton is used.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
