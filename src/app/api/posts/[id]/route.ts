/**
 * GET /api/posts/[id] — full post detail: versions, variants, evaluations,
 * approvals, schedules, outbox, publications. Auth required.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/auth/guard";
import { fromJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;

  const { id } = await ctx.params;
  const post = await db.post.findUnique({
    where: { id },
    include: {
      versions: { orderBy: { versionNumber: "desc" }, include: { variants: true } },
      evaluations: { orderBy: { createdAt: "desc" }, take: 60 },
      approvalEvents: { orderBy: { createdAt: "desc" }, include: { user: { select: { email: true } } } },
      schedules: { orderBy: { scheduledFor: "desc" } },
      outbox: { orderBy: { createdAt: "desc" } },
      publications: true,
      idea: { include: { angles: true, researchItem: { include: { claims: true } } } },
    },
  });

  if (!post) return NextResponse.json({ error: "Post not found." }, { status: 404 });

  return NextResponse.json({
    post: {
      ...post,
      versions: post.versions.map((v) => ({
        ...v,
        voice: fromJson<Record<string, unknown>>(v.voiceJson, {}),
        claims: fromJson<unknown[]>(v.claimsJson, []),
      })),
    },
  });
}
