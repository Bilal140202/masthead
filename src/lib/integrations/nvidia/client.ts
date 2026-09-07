/**
 * NVIDIA NIM CLIENT (§24) — OpenAI-compatible inference endpoint.
 * ALL NIM traffic goes through this module. No raw NIM fetches elsewhere.
 * Handles: timeouts, bounded retries, usage tracking, JSON structured output,
 * error classification.
 */
import { getConfig } from "@/lib/config";
import { createLogger, redact } from "@/lib/logger";
import { ClassifiedError, backoffMs, classifyHttpError, sleep } from "@/lib/integrations/errors";

const log = createLogger("nvidia");

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface NimUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface NimResult {
  content: string;
  usage: NimUsage;
  model: string;
  attempts: number;
}

export class NimNotConfiguredError extends Error {
  constructor() {
    super("NVIDIA_API_KEY is not configured. Add it to your .env file.");
    this.name = "NimNotConfiguredError";
  }
}

async function callOnce(
  messages: ChatMessage[],
  model: string,
  maxTokens: number,
  temperature: number,
  timeoutMs: number,
): Promise<NimResult> {
  const cfg = getConfig();
  if (!cfg.nvidiaApiKey) throw new NimNotConfiguredError();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cfg.nimBaseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.nvidiaApiKey}`,
        Accept: "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      throw classifyHttpError(res.status, bodyText);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      model?: string;
    };

    const content = data.choices?.[0]?.message?.content ?? "";
    if (!content) throw new ClassifiedError("Empty completion from NIM.", "RETRYABLE");

    return {
      content,
      usage: {
        promptTokens: data.usage?.prompt_tokens ?? 0,
        completionTokens: data.usage?.completion_tokens ?? 0,
        totalTokens: data.usage?.total_tokens ?? 0,
      },
      model: data.model ?? model,
      attempts: 1,
    };
  } catch (err) {
    if (err instanceof ClassifiedError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new ClassifiedError(`NIM timeout after ${timeoutMs}ms.`, "RETRYABLE", undefined, err);
    }
    throw new ClassifiedError(
      `NIM request failed: ${err instanceof Error ? err.message : String(err)}`,
      "RETRYABLE",
      undefined,
      err,
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Chat completion with bounded exponential backoff on RETRYABLE errors. */
export async function chat(
  messages: ChatMessage[],
  opts: {
    model?: string;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    maxAttempts?: number;
  } = {},
): Promise<NimResult> {
  const cfg = getConfig();
  const model = opts.model ?? cfg.models.writer;
  const maxTokens = opts.maxTokens ?? cfg.limits.aiMaxOutputTokens;
  const timeoutMs = opts.timeoutMs ?? cfg.limits.aiTimeoutMs;
  const maxAttempts = opts.maxAttempts ?? cfg.limits.maxJobAttempts;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await callOnce(messages, model, maxTokens, opts.temperature ?? 0.7, timeoutMs);
      log.info("nim.chat", {
        event: "completion",
        model,
        attempts: attempt,
        tokens: result.usage.totalTokens,
      });
      return { ...result, attempts: attempt };
    } catch (err) {
      lastError = err;
      const kind = err instanceof ClassifiedError ? err.kind : "RETRYABLE";
      if (kind !== "RETRYABLE" || attempt === maxAttempts) break;
      const wait = backoffMs(attempt);
      log.warn("nim.retry", { event: "retry", model, attempt, waitMs: wait });
      await sleep(wait);
    }
  }
  throw lastError;
}

function extractJson(raw: string): string {
  // Tolerate markdown fences if a model adds them despite instructions.
  const trimmed = raw.trim();
  const fence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fence ? fence[1] : trimmed;
}

/** JSON structured output with ONE bounded repair pass. Validates via caller fn. */
export async function chatJson<T>(
  messages: ChatMessage[],
  validate: (data: unknown) => T,
  opts: { model?: string; maxTokens?: number; temperature?: number; timeoutMs?: number } = {},
): Promise<{ data: T; usage: NimUsage; model: string; attempts: number }> {
  const first = await chat(
    [{ role: "system", content: "You are a precise assistant. Output strict JSON only." }, ...messages],
    { ...opts, temperature: opts.temperature ?? 0.4 },
  );
  try {
    return {
      data: validate(JSON.parse(extractJson(first.content))),
      usage: first.usage,
      model: first.model,
      attempts: first.attempts,
    };
  } catch {
    log.warn("nim.json_repair", { event: "json_repair" });
    const repair = await chat(
      [
        ...messages,
        { role: "assistant", content: first.content.slice(0, 4000) },
        {
          role: "user",
          content:
            "Your previous output was not valid JSON. Return the same information as strict JSON only. No prose, no fences.",
        },
      ],
      { ...opts, temperature: 0.1 },
    );
    const data = validate(JSON.parse(extractJson(repair.content))); // throws → job retry/error path
    return {
      data,
      usage: {
        promptTokens: first.usage.promptTokens + repair.usage.promptTokens,
        completionTokens: first.usage.completionTokens + repair.usage.completionTokens,
        totalTokens: first.usage.totalTokens + repair.usage.totalTokens,
      },
      model: repair.model,
      attempts: first.attempts + repair.attempts,
    };
  }
}

/** Probe used by doctor + Settings → Test integration. Never logs the key. */
export async function probeNim(): Promise<{ ok: boolean; detail: string }> {
  try {
    const r = await chat(
      [{ role: "user", content: "Reply with exactly: pong" }],
      { maxTokens: 8, temperature: 0, maxAttempts: 1, timeoutMs: 15_000 },
    );
    return { ok: r.content.toLowerCase().includes("pong"), detail: `Model responded (${r.model}).` };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : "Unknown error",
    };
  }
}
