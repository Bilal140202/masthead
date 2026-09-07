/**
 * ANALYTICS PIPELINE (§40, §41) — snapshots, never overwrites; only metrics the
 * provider actually exposes; never fabricates numbers. Weekly strategy reports
 * recommend — they never rewrite strategy.
 */
import { db } from "@/lib/db";
import { chatJson } from "@/lib/integrations/nvidia/client";
import { getConfig } from "@/lib/config";
import { analyticsSummaryPrompt } from "@/lib/core/prompts";
import { notify } from "@/lib/integrations/discord/notifier";
import { toJson } from "@/lib/json";
import { systemEvent } from "./shared";

const SNAPSHOT_OFFSETS_HOURS = [1, 6, 24, 48, 168]; // 1h, 6h, 24h, 48h, 7d

/**
 * Collect metric snapshots. Metrics come from the provider (Buffer) when
 * available; when a provider exposes nothing, NOTHING is stored — recorded as
 * unavailable instead of guessed (§40).
 */
export async function collectAnalytics(): Promise<{ snapshots: number; unavailable: number }> {
  const cfg = getConfig();
  const publications = await db.publication.findMany({
    orderBy: { publishedAt: "desc" },
    take: 100,
  });

  let snapshots = 0;
  let unavailable = 0;

  for (const pub of publications) {
    const ageHours = (Date.now() - pub.publishedAt.getTime()) / 3_600_000;
    const dueOffsets = SNAPSHOT_OFFSETS_HOURS.filter((h) => ageHours >= h);
    if (dueOffsets.length === 0) continue;

    const existing = await db.metricSnapshot.findMany({
      where: { publicationId: pub.id },
      select: { capturedAt: true },
    });
    const haveHours = new Set(existing.map((s) => {
      const h = Math.round((s.capturedAt.getTime() - pub.publishedAt.getTime()) / 3_600_000);
      return SNAPSHOT_OFFSETS_HOURS.reduce((best, o) => (Math.abs(o - h) < Math.abs(best - h) ? o : best), 0);
    }));

    const missing = dueOffsets.filter((h) => !haveHours.has(h));
    if (missing.length === 0) continue;

    const metrics = await fetchProviderMetrics(pub.externalId, pub.platform);

    for (const offset of missing) {
      if (!metrics) {
        unavailable++;
        await db.systemEvent.create({
          data: {
            level: "INFO", service: "analytics", event: "METRICS_UNAVAILABLE",
            message: `No metrics available from provider for ${pub.platform} publication ${pub.id} (+${offset}h).`,
            contextJson: toJson({ publicationId: pub.id, offsetHours: offset }),
          },
        });
        continue;
      }
      await db.metricSnapshot.create({
        data: {
          publicationId: pub.id,
          platform: pub.platform,
          impressions: metrics.impressions ?? null,
          likes: metrics.likes ?? null,
          replies: metrics.replies ?? null,
          reposts: metrics.reposts ?? null,
          quotes: metrics.quotes ?? null,
          clicks: metrics.clicks ?? null,
          rawJson: toJson(metrics),
        },
      });
      snapshots++;
    }
  }
  void cfg;
  return { snapshots, unavailable };
}

async function fetchProviderMetrics(_externalId: string, _platform: string): Promise<Partial<Record<"impressions" | "likes" | "replies" | "reposts" | "quotes" | "clicks", number>> | null> {
  // Honest default: Buffer's publishing GraphQL surface does not expose a
  // stable public analytics query for all plans. Rather than fabricate numbers,
  // Masthead records "unavailable" until an operator configures a source that
  // provides them (see docs/API_COMPATIBILITY.md).
  return null;
}

/** Weekly strategy report (§41): describes, recommends — never rewrites strategy. */
export async function weeklyStrategyReport(): Promise<string> {
  const cfg = getConfig();
  const periodEnd = new Date();
  const periodStart = new Date(Date.now() - 7 * 24 * 3_600_000);

  const pubs = await db.publication.findMany({ where: { publishedAt: { gte: periodStart } } });
  const snapshots = await db.metricSnapshot.findMany({
    where: { capturedAt: { gte: periodStart } },
  });
  const posts = await db.post.count({ where: { createdAt: { gte: periodStart } } });
  const rejected = await db.post.count({ where: { status: "REJECTED" } });

  const stats = JSON.stringify(
    {
      published: pubs.length,
      postsCreated: posts,
      rejectedByQuality: rejected,
      metricSnapshots: snapshots.length,
      platforms: [...new Set(pubs.map((p) => p.platform))],
    },
    null,
    1,
  );

  let summary = "Not enough data for a strategy report yet.";
  let recommendations: string[] = [];
  try {
    const { data } = await chatJson<{ summary: string; observations: string[]; suggestions: string[] }>(
      [{ role: "user", content: analyticsSummaryPrompt(stats) }],
      (raw) => raw as { summary: string; observations: string[]; suggestions: string[] },
      { model: cfg.models.analytics, temperature: 0.4 },
    );
    summary = data.summary;
    recommendations = [...(data.observations ?? []).map((o) => `Observation: ${o}`), ...(data.suggestions ?? []).map((s) => `Suggestion: ${s}`)];
  } catch (err) {
    await systemEvent("WARN", "analytics", "STRATEGY_LLM_FAILED", err instanceof Error ? err.message : String(err));
  }

  const report = await db.strategyReport.create({
    data: {
      periodStart,
      periodEnd,
      summary,
      recommendationsJson: JSON.stringify(recommendations),
      metricsJson: stats,
    },
  });

  await notify("WEEKLY_REPORT", { title: "Weekly strategy report ready", description: summary.slice(0, 800), level: "info" });
  return report.id;
}
