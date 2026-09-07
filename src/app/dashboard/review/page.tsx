"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StateBadge } from "../page";

interface PostRow {
  id: string;
  topic: string;
  status: string;
  createdAt: string;
  currentVersion: { id: string; versionNumber: number; hook: string } | null;
}

export default function ReviewPage() {
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch("/api/posts")
        .then((r) => r.json())
        .then((d) => setPosts(d.posts ?? []))
        .finally(() => setLoading(false));
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  const actionable = posts.filter((p) => p.status === "WAITING_APPROVAL");
  const recent = posts.filter((p) => ["APPROVED", "ITERATING", "REJECTED"].includes(p.status));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-bold">Review queue</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Quality-passed drafts wait here. Approve, iterate with instructions, or reject —
          nothing publishes until you act.
        </p>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-black/5" />
      ) : actionable.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-neutral-400">
            Nothing waiting for approval. Run research on the overview page to feed the pipeline.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {actionable.map((p) => (
            <Card key={p.id} className="transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs font-medium uppercase tracking-wider text-neutral-400">
                    v{p.currentVersion?.versionNumber ?? "?"} · {new Date(p.createdAt).toLocaleDateString()}
                  </CardTitle>
                  <StateBadge status={p.status} />
                </div>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-1 font-editorial text-lg font-bold">{p.currentVersion?.hook || p.topic}</p>
                <p className="mt-1.5 line-clamp-2 text-sm text-neutral-500">{p.topic}</p>
                <Button asChild className="mt-4 w-full bg-[#191613] hover:bg-black">
                  <Link href={`/dashboard/posts/${p.id}`}>Review this post</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Recently actioned</CardTitle></CardHeader>
          <CardContent className="divide-y divide-black/5">
            {recent.slice(0, 6).map((p) => (
              <Link key={p.id} href={`/dashboard/posts/${p.id}`} className="flex items-center justify-between py-2.5 hover:bg-black/[0.02]">
                <span className="truncate text-sm">{p.topic}</span>
                <StateBadge status={p.status} />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
