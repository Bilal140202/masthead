"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { StateBadge } from "../../page";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  ThumbsDown,
  ThumbsUp,
  XCircle,
  RefreshCw,
  CalendarPlus,
} from "lucide-react";

interface Variant {
  id: string;
  platform: string;
  body: string;
  threadItems: string;
  isThread: boolean;
  validationJson: string;
}

interface Version {
  id: string;
  versionNumber: number;
  body: string;
  hook: string;
  instruction: string;
  authorType: string;
  claims: unknown[];
  createdAt: string;
  variants: Variant[];
}

interface PostDetail {
  id: string;
  topic: string;
  status: string;
  currentVersionId: string | null;
  revisionRound: number;
  failureReason: string;
  versions: Version[];
  evaluations: Array<{ id: string; critic: string; verdict: string; score: number; evidenceJson: string; round: number; createdAt: string }>;
  approvalEvents: Array<{ id: string; action: string; comment: string; createdAt: string; user: { email: string } }>;
  schedules: Array<{ id: string; platform: string; scheduledFor: string; status: string }>;
  publications: Array<{ id: string; platform: string; externalUrl: string; publishedAt: string }>;
}

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [instruction, setInstruction] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [platformX, setPlatformX] = useState(true);
  const [platformThreads, setPlatformThreads] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    fetch(`/api/posts/${id}`)
      .then((r) => r.json())
      .then((d) => setPost(d.post ?? null))
      .catch(() => null);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    try {
      const res = await fetch(`/api/posts/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: post?.currentVersionId, ...extra }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast({ title: "Action refused", description: d.error ?? "Unknown error", variant: "destructive" });
      } else {
        toast({ title: `Action: ${action}`, description: d.status ? `Post is now ${d.status}.` : "" });
        if (["approve", "reject", "cancel"].includes(action)) router.push("/dashboard/review");
      }
      load();
    } finally {
      setBusy("");
    }
  };

  if (!post) return <div className="h-64 animate-pulse rounded-2xl bg-black/5" />;

  const current = post.versions.find((v) => v.id === post.currentVersionId) ?? post.versions[0];
  const actionable = post.status === "WAITING_APPROVAL";
  const latestEvals = post.evaluations.filter((e) => e.round === post.revisionRound && e.critic !== "decision");

  return (
    <div className="space-y-6">
      <button onClick={() => router.push("/dashboard/review")} className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-black">
        <ChevronLeft className="h-4 w-4" /> Back to review queue
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StateBadge status={post.status} />
            <Badge variant="outline" className="text-[11px] text-neutral-500">round {post.revisionRound}</Badge>
            {post.versions.length > 0 && <Badge variant="outline" className="text-[11px] text-neutral-500">{post.versions.length} version{post.versions.length === 1 ? "" : "s"}</Badge>}
          </div>
          <h1 className="mt-2 font-editorial text-2xl font-bold leading-snug">{post.topic}</h1>
          {post.failureReason && <p className="mt-1 text-sm text-red-600">{post.failureReason}</p>}
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap gap-2">
          {actionable && (
            <>
              <Button disabled={!!busy} onClick={() => act("approve")} className="bg-emerald-600 hover:bg-emerald-700">
                <ThumbsUp className="mr-1.5 h-4 w-4" /> Approve v{current?.versionNumber}
              </Button>
              <Button disabled={!!busy || instruction.trim().length < 3} onClick={() => act("iterate", { instruction })} variant="outline">
                <RefreshCw className="mr-1.5 h-4 w-4" /> Iterate
              </Button>
              <Button disabled={!!busy} onClick={() => act("reject")} variant="destructive">
                <ThumbsDown className="mr-1.5 h-4 w-4" /> Reject
              </Button>
            </>
          )}
          {post.status === "APPROVED" && (
            <Button
              disabled={!!busy || !scheduleAt}
              onClick={() =>
                act("schedule", {
                  scheduledFor: new Date(scheduleAt).toISOString(),
                  platforms: [platformX ? "X" : null, platformThreads ? "THREADS" : null].filter(Boolean),
                })
              }
              className="bg-[#191613] hover:bg-black"
            >
              <CalendarPlus className="mr-1.5 h-4 w-4" /> Schedule
            </Button>
          )}
          {(post.status === "BLOCKED" || post.status === "FAILED") && (
            <Button disabled={!!busy} onClick={() => act("retry")} variant="outline">
              Retry → SCHEDULED
            </Button>
          )}
          {["APPROVED", "SCHEDULED"].includes(post.status) && (
            <Button disabled={!!busy} onClick={() => act("cancel")} variant="ghost">Cancel</Button>
          )}
        </div>
      </div>

      {post.status === "APPROVED" && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><Clock className="h-4 w-4" /> Schedule this post</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="when">Publish at (your local time)</Label>
                <Input id="when" type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
              </div>
              <div className="flex gap-4 pb-2 text-sm">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={platformX} onChange={(e) => setPlatformX(e.target.checked)} /> X</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={platformThreads} onChange={(e) => setPlatformThreads(e.target.checked)} /> Threads</label>
              </div>
            </div>
            <p className="text-xs text-neutral-400">
              Schedules persist in your database and survive restarts. The kill switch is still checked at the moment of publishing.
            </p>
          </CardContent>
        </Card>
      )}

      {actionable && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Iterate with instructions (§38)</CardTitle></CardHeader>
          <CardContent>
            <Textarea
              placeholder="e.g. Make this less explanatory. Make the hook stronger. Remove the CTA."
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              className="min-h-20"
            />
            <p className="mt-2 text-xs text-neutral-400">A new version is created — previous versions are never overwritten.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        {/* Current version + variants */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-neutral-500">
              Version {current?.versionNumber} {current && post.currentVersionId !== current.id && "(stale)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {current?.hook && <p className="mb-3 font-editorial text-lg font-semibold">{current.hook}</p>}
            <Tabs defaultValue={current?.variants[0]?.platform ?? "X"}>
              <TabsList>
                {current?.variants.map((v) => (
                  <TabsTrigger key={v.id} value={v.platform}>
                    {v.platform}
                    {JSON.parse(v.validationJson || "{}")?.valid === false && <AlertTriangle className="ml-1.5 inline h-3 w-3 text-red-500" />}
                  </TabsTrigger>
                ))}
              </TabsList>
              {current?.variants.map((v) => {
                const validation = JSON.parse(v.validationJson || "{}") as { valid?: boolean; issues?: Array<{ message: string }> };
                const items = v.isThread ? (JSON.parse(v.threadItems || "[]") as string[]) : [v.body];
                return (
                  <TabsContent key={v.id} value={v.platform} className="space-y-2">
                    {items.map((item, i) => (
                      <div key={i} className="whitespace-pre-wrap rounded-xl border border-black/10 bg-white p-4 text-sm leading-relaxed">
                        {v.isThread && (
                          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#C2402A]">
                            {i + 1} / {items.length}
                          </span>
                        )}
                        {item}
                      </div>
                    ))}
                    <div className={`flex items-center gap-1.5 text-xs ${validation.valid ? "text-emerald-600" : "text-red-600"}`}>
                      {validation.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {validation.valid
                        ? "Deterministic platform validation passed"
                        : validation.issues?.map((i) => i.message).join(" · ")}
                    </div>
                  </TabsContent>
                );
              })}
            </Tabs>
            {current?.claims && (current.claims as Array<{ statement: string; claimType: string; sourceUrl?: string }>).length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Claim ledger</p>
                <div className="space-y-1.5">
                  {(current.claims as Array<{ statement: string; claimType: string; sourceUrl?: string }>).map((c, i) => (
                    <div key={i} className="rounded-lg border border-black/10 bg-white p-2.5 text-xs">
                      <Badge variant="outline" className="mr-2 text-[10px]">{c.claimType}</Badge>
                      {c.statement}
                      {c.sourceUrl && (
                        <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="ml-1 text-[#C2402A] hover:underline">source ↗</a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* Critic panel */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Critic panel (this round)</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {latestEvals.length === 0 && <p className="text-sm text-neutral-400">No evaluations yet.</p>}
              {latestEvals.map((e) => {
                const evidence = JSON.parse(e.evidenceJson || "[]") as string[];
                return (
                  <details key={e.id} className="rounded-lg border border-black/10 bg-white p-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
                      <span className="font-semibold">{e.critic}</span>
                      <span className={`flex items-center gap-1 text-xs font-bold ${
                        e.verdict === "PASS" ? "text-emerald-600" : e.verdict === "WARN" ? "text-amber-600" : "text-red-600"
                      }`}>
                        {e.verdict} · {(e.score * 100).toFixed(0)}
                      </span>
                    </summary>
                    <ul className="mt-2 space-y-1 text-xs text-neutral-500">
                      {evidence.slice(0, 6).map((ev, i) => <li key={i}>• {ev}</li>)}
                    </ul>
                  </details>
                );
              })}
            </CardContent>
          </Card>

          {/* History */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">History</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {post.approvalEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/[0.03] px-3 py-2">
                  <span className="font-semibold">{ev.action}</span>
                  <span className="truncate text-neutral-400">{ev.user.email} · {new Date(ev.createdAt).toLocaleString()}</span>
                </div>
              ))}
              {post.schedules.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sky-800">
                  <span>SCHEDULE · {s.platform}</span>
                  <span>{new Date(s.scheduledFor).toLocaleString()} · {s.status}</span>
                </div>
              ))}
              {post.publications.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
                  <span>PUBLISHED · {p.platform}</span>
                  {p.externalUrl ? (
                    <a href={p.externalUrl} target="_blank" rel="noreferrer" className="underline">open ↗</a>
                  ) : (
                    <span>{new Date(p.publishedAt).toLocaleString()}</span>
                  )}
                </div>
              ))}
              {post.approvalEvents.length + post.schedules.length + post.publications.length === 0 && (
                <p className="text-neutral-400">No history yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
