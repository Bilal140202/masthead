"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  AlertTriangle,
  CheckCircle2,
  Newspaper,
  Play,
  Clock,
  XCircle,
  Info,
} from "lucide-react";

interface PostRow {
  id: string;
  topic: string;
  status: string;
  createdAt: string;
  currentVersion: { id: string; versionNumber: number; hook: string } | null;
  publications: Array<{ id: string; platform: string; externalUrl: string; publishedAt: string }>;
}

interface SystemStatus {
  queue: { reachable: boolean; waiting: number; active: number; completed: number; failed: number };
  killSwitch: { enabled: boolean };
  events: Array<{ id: string; level: string; service: string; event: string; message: string; at: string }>;
}

const STATE_STYLES: Record<string, string> = {
  WAITING_APPROVAL: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  SCHEDULED: "bg-sky-100 text-sky-800",
  PUBLISHED: "bg-emerald-600 text-white",
  REJECTED: "bg-neutral-200 text-neutral-600",
  FAILED: "bg-red-100 text-red-700",
  BLOCKED: "bg-red-200 text-red-900",
  ITERATING: "bg-orange-100 text-orange-800",
  REVISING: "bg-orange-50 text-orange-700",
  QUALITY_REVIEW: "bg-violet-100 text-violet-800",
  DRAFTED: "bg-stone-200 text-stone-700",
  QUALITY_PASSED: "bg-teal-100 text-teal-800",
  CANCELLED: "bg-neutral-100 text-neutral-500",
};

export function StateBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={`border-transparent text-[11px] font-semibold ${STATE_STYLES[status] ?? "bg-neutral-100"}`}>
      {status}
    </Badge>
  );
}

export default function DashboardPage() {
  const { toast } = useToast();
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [counts, setCounts] = useState<Array<{ status: string; count: number }>>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/posts").then((r) => r.json()).then((d) => {
      setPosts(d.posts ?? []);
      setCounts(d.counts ?? []);
    }).catch(() => null);
    fetch("/api/ops/statuses", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => null);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const runResearch = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/ops/trigger-research", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await res.json();
      toast({
        title: d.ok ? "Research run queued" : "Could not queue",
        description: d.note ?? d.error ?? "",
      });
    } finally {
      setBusy(false);
    }
  };

  const waiting = counts.find((c) => c.status === "WAITING_APPROVAL")?.count ?? 0;
  const pipelineStages = ["DRAFTED", "QUALITY_REVIEW", "REVISING", "QUALITY_PASSED", "WAITING_APPROVAL", "APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED"];

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold">Editorial desk</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {waiting > 0 ? `${waiting} post${waiting === 1 ? "" : "s"} waiting for your review.` : "Pipeline is quiet. Run research to feed it."}
          </p>
        </div>
        <Button onClick={runResearch} disabled={busy} className="bg-[#191613] hover:bg-black">
          <Play className="mr-2 h-4 w-4" />
          {busy ? "Queueing…" : "Run research"}
        </Button>
      </div>

      {/* Status strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><Newspaper className="h-4 w-4" /> In pipeline</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{posts.filter((p) => !["PUBLISHED", "REJECTED", "CANCELLED"].includes(p.status)).length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><Clock className="h-4 w-4" /> Queue</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">
            {status ? (
              <span className={status.queue.reachable ? "" : "text-red-600"}>{status.queue.waiting + status.queue.active} jobs</span>
            ) : "—"}
            <span className="ml-2 align-middle text-xs font-normal text-neutral-400">{status?.queue.reachable ? "redis up" : "redis down"}</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><CheckCircle2 className="h-4 w-4" /> Published</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{counts.find((c) => c.status === "PUBLISHED")?.count ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><AlertTriangle className="h-4 w-4" /> Failed / blocked</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">
            {(counts.find((c) => c.status === "FAILED")?.count ?? 0) + (counts.find((c) => c.status === "BLOCKED")?.count ?? 0)}
          </CardContent>
        </Card>
      </div>

      {/* Pipeline stages */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Pipeline</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {pipelineStages.map((s, i) => {
            const n = counts.find((c) => c.status === s)?.count ?? 0;
            return (
              <span key={s} className="flex items-center gap-2">
                <StateBadge status={s} />
                <span className="text-sm font-semibold">{n}</span>
                {i < pipelineStages.length - 1 && <span className="text-neutral-300">→</span>}
              </span>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        {/* Recent posts */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">Recent posts</CardTitle>
          </CardHeader>
          <CardContent>
            {posts.length === 0 ? (
              <div className="py-10 text-center text-sm text-neutral-400">
                No posts yet. Click <strong>Run research</strong> — the pipeline will draft,
                critique and then stop here for your review.
              </div>
            ) : (
              <div className="divide-y divide-black/5">
                {posts.slice(0, 8).map((p) => (
                  <Link key={p.id} href={`/dashboard/posts/${p.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:bg-black/[0.02]">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.topic}</p>
                      <p className="text-xs text-neutral-400">
                        {p.currentVersion ? `v${p.currentVersion.versionNumber} · ` : ""}
                        {new Date(p.createdAt).toLocaleString()}
                        {p.publications.length > 0 && ` · published to ${p.publications.map((x) => x.platform).join(", ")}`}
                      </p>
                    </div>
                    <StateBadge status={p.status} />
                  </Link>
                ))}
              </div>
            )}
            <div className="mt-3 text-right">
              <Link href="/dashboard/review" className="text-xs font-medium text-[#C2402A] hover:underline">Go to review queue →</Link>
            </div>
          </CardContent>
        </Card>

        {/* System events */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">System events</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="max-h-80 pr-3">
              {!status || status.events.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-400">No events yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {status.events.map((e) => (
                    <div key={e.id} className="flex gap-2.5 text-xs">
                      {e.level === "ALERT" || e.level === "ERROR" ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                      ) : e.level === "WARN" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold">{e.event} <span className="font-normal text-neutral-400">· {e.service}</span></p>
                        <p className="break-words text-neutral-500">{e.message}</p>
                        <p className="text-neutral-300">{new Date(e.at).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
