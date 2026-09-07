/**
 * RESEARCH PIPELINE (§26, §27)
 * "Find things worth saying something original about" — not rewriting trending news.
 * Produces ResearchItems + Claims; promotes the best into Ideas (CANDIDATE).
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { chatJson } from "@/lib/integrations/nvidia/client";
import { researchPrompt, strategizePrompt } from "@/lib/core/prompts";
import { checkClaims, type LedgerClaim } from "@/lib/core/claims";
import { checkOriginality, type OriginalityCandidate } from "@/lib/core/originality";
import { enqueue } from "@/lib/queue/jobs";
import { systemEvent } from "./shared";
import { fromJson, toJson } from "@/lib/json";

interface ResearchOutput {
  items: Array<{
    topic: string;
    summary: string;
    category: string;
    sourceType: string;
    score: number;
    claims: LedgerClaim[];
  }>;
}

const CATEGORIES = ["AI", "TECH", "PRODUCT", "RESEARCH", "DISCUSSION", "EVERGREEN"];

export async function runResearch(): Promise<{ created: number; promoted: number }> {
  const cfg = getConfig();

  // Originality input: recent topics to avoid repeating ourselves (§28).
  const recent = await db.researchItem.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { topic: true },
  });
  const memory = recent.map((r) => r.topic).join(" | ").slice(0, 1200);

  const { data } = await chatJson<ResearchOutput>(
    [
      {
        role: "user",
        content: researchPrompt({
          categories: CATEGORIES,
          count: Math.min(5, cfg.limits.maxResearchItemsPerRun),
          context: memory,
        }),
      },
    ],
    (raw) => {
      const out = raw as ResearchOutput;
      if (!Array.isArray(out.items) || out.items.length === 0) throw new Error("No research items returned");
      return out;
    },
    { model: cfg.models.research, temperature: 0.8 },
  );

  let created = 0;
  let promoted = 0;

  for (const item of data.items.slice(0, cfg.limits.maxResearchItemsPerRun)) {
    if (!item.topic || !item.summary) continue;

    const claimCheck = checkClaims(item.claims ?? []);

    const existingSameTopic = await db.researchItem.findFirst({
      where: { topic: { equals: item.topic } },
      select: { id: true },
    });
    if (existingSameTopic) continue; // exact topical duplicate

    const researchItem = await db.researchItem.create({
      data: {
        topic: item.topic.slice(0, 300),
        summary: item.summary,
        category: CATEGORIES.includes(item.category) ? item.category : "TECH",
        sourceType: item.sourceType === "EVERGREEN" ? "EVERGREEN" : "MODEL",
        score: Math.max(0, Math.min(1, Number(item.score) || 0.5)),
        status: "DISCOVERED",
        rawJson: toJson(item),
      },
    });
    created++;

    for (const claim of item.claims ?? []) {
      await db.claim.create({
        data: {
          researchItemId: researchItem.id,
          statement: claim.statement,
          sourceUrl: claim.sourceUrl ?? "",
          evidence: claim.evidence ?? "",
          claimType: claim.claimType,
          confidence: claim.confidence ?? 0.5,
          verificationStatus: claim.claimType === "FACT" ? "UNVERIFIED" : "UNVERIFIED",
        },
      });
    }

    if (!claimCheck.ok) {
      await systemEvent(
        "WARN",
        "research",
        "CLAIM_CHECK_FAILED",
        `Research item "${item.topic}" has claim problems: ${claimCheck.problems.join(" ")}`,
        { researchItemId: researchItem.id },
      );
    }

    // Strategize: is there an original angle worth pursuing? (§41 respects human strategy)
    const idea = await promoteBestAngle(researchItem.id, item.topic, item.summary);
    if (idea) promoted++;
  }

  await systemEvent("INFO", "research", "RESEARCH_RUN", `Research run created ${created} items, promoted ${promoted}.`);
  return { created, promoted };
}

async function promoteBestAngle(
  researchItemId: string,
  topic: string,
  summary: string,
): Promise<string | null> {
  const cfg = getConfig();

  const { data: strategy } = await chatJson<{
    worth_publishing: boolean;
    reason: string;
    angles: Array<{ statement: string; rationale: string }>;
  }>(
    [{ role: "user", content: strategizePrompt(topic, summary) }],
    (raw) => raw as { worth_publishing: boolean; reason: string; angles: Array<{ statement: string; rationale: string }> },
    { model: cfg.models.research, temperature: 0.6 },
  );

  await db.researchItem.update({ where: { id: researchItemId }, data: { status: "PROMOTED" } });

  if (!strategy.worth_publishing || !strategy.angles?.length) {
    await systemEvent("INFO", "research", "NOT_WORTH_PUBLISHING", `Rejected "${topic}": ${strategy.reason}`);
    return null;
  }

  // Originality gate against existing ideas (§28)
  const recentIdeas = (await db.idea.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, title: true, rationale: true },
  })) as unknown as OriginalityCandidate[];
  const originality = checkOriginality(
    { body: strategy.angles[0].statement, topic },
    recentIdeas.map((i) => ({ id: i.id, body: `${i.title} ${i.rationale}`, topic: i.title })),
  );
  if (!originality.original) {
    await systemEvent("INFO", "research", "DUPLICATE_IDEA", `Idea rejected: ${originality.reasons.join(" ")}`);
    return null;
  }

  const idea = await db.idea.create({
    data: {
      researchItemId,
      title: strategy.angles[0].statement.slice(0, 300),
      rationale: strategy.reason,
      pillar: "GENERAL",
      score: 0.6,
      status: "CANDIDATE",
    },
  });

  for (const [i, angle] of strategy.angles.entries()) {
    await db.angle.create({
      data: { ideaId: idea.id, statement: angle.statement, rationale: angle.rationale, chosen: i === 0 },
    });
  }

  return idea.id;
}

/** Enqueue a full pipeline run: research → (best idea) → generate. */
export async function triggerResearchRun(): Promise<string> {
  const res = await enqueue("research", { triggeredAt: new Date().toISOString() }, {
    dedupeKey: `research:${Math.floor(Date.now() / 60_000)}`, // one run per minute max
  });
  if (!res) throw new Error("Queue is full — research run refused (resource protection).");
  return res.jobId;
}

export { fromJson };
