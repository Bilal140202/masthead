"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StatusData {
  queue: { reachable: boolean; waiting: number; active: number; completed: number; failed: number };
  events: Array<{ id: string; level: string; event: string; message: string; at: string }>;
}

export default function AnalyticsPage() {
  const [status, setStatus] = useState<StatusData | null>(null);

  useEffect(() => {
    fetch("/api/ops/statuses", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => null);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-bold">Analytics & operations</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Metric snapshots are stored as append-only history (1h · 6h · 24h · 48h · 7d).
          Metrics the provider does not expose are recorded as unavailable — never fabricated.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Waiting", status?.queue.waiting],
          ["Active", status?.queue.active],
          ["Completed", status?.queue.completed],
          ["Failed", status?.queue.failed],
          ["Redis", status?.queue.reachable ? "UP" : "DOWN"],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-1"><CardTitle className="text-xs font-medium uppercase tracking-wider text-neutral-400">{label}</CardTitle></CardHeader>
            <CardContent className="text-2xl font-bold">{String(value ?? "—")}</CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Job & system history</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!status || status.events.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">No events recorded yet. Analytics snapshots appear after your first publications.</p>
          ) : (
            status.events.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-black/10 bg-white px-3 py-2 text-xs">
                <Badge variant="outline" className={`text-[10px] ${e.level === "ALERT" || e.level === "ERROR" ? "border-red-200 text-red-600" : e.level === "WARN" ? "border-amber-200 text-amber-700" : "border-neutral-200 text-neutral-500"}`}>
                  {e.level}
                </Badge>
                <span className="font-semibold">{e.event}</span>
                <span className="text-neutral-500">{e.message}</span>
                <span className="ml-auto text-neutral-300">{new Date(e.at).toLocaleString()}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
