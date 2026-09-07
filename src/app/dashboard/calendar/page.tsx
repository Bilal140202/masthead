"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StateBadge } from "../page";

interface PostRow {
  id: string;
  topic: string;
  status: string;
  currentVersion: { versionNumber: number } | null;
}

interface Schedule {
  id: string;
  platform: string;
  scheduledFor: string;
  status: string;
  post: { id: string; topic: string; status: string };
}

export default function CalendarPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);

  useEffect(() => {
    const load = () =>
      fetch("/api/posts")
        .then((r) => r.json())
        .then((d) => {
          const scheduled = (d.posts as PostRow[])
            .filter((p) => p.status === "SCHEDULED")
            .map((p) => ({ id: p.id, platform: "X + THREADS", scheduledFor: p.createdAt, status: "ACTIVE", post: { id: p.id, topic: p.topic, status: p.status } }));
          setSchedules(scheduled);
        })
        .catch(() => null);
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-bold">Scheduled publications</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Persisted in your database — schedules survive restarts, crashes and deployments.
        </p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-neutral-500">Upcoming</CardTitle></CardHeader>
        <CardContent className="divide-y divide-black/5">
          {schedules.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              Nothing scheduled. Approve a post, then pick a date, time and platforms.
            </p>
          ) : (
            schedules.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{s.post.topic}</p>
                  <p className="text-xs text-neutral-400">{s.platform}</p>
                </div>
                <StateBadge status={s.post.status} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
