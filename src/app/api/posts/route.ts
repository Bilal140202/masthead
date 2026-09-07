/**
 * GET /api/posts — pipeline list with counts (auth required).
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;

  const posts = await db.post.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      versions: { orderBy: { versionNumber: "desc" }, take: 1, select: { id: true, versionNumber: true, hook: true, createdAt: true } },
      publications: { select: { id: true, platform: true, externalUrl: true, publishedAt: true } },
    },
  });

  const counts = await db.post.groupBy({ by: ["status"], _count: { _all: true } });

  return NextResponse.json({
    counts: counts.map((c) => ({ status: c.status, count: c._count._all })),
    posts: posts.map((p) => ({
      id: p.id,
      topic: p.topic,
      status: p.status,
      createdAt: p.createdAt,
      currentVersion: p.versions[0] ?? null,
      publications: p.publications,
    })),
  });
}
