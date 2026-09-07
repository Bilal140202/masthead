/**
 * BUFFER ADAPTER (§35) — the ONLY module that knows Buffer exists.
 * The application talks to the `Publisher` interface; swapping providers means
 * implementing one file.
 *
 * Handles: HTTP failures, GraphQL error envelopes (HTTP 200 + errors = FAILURE),
 * typed mutation errors, rate limits, auth failures, disconnected channels.
 */
import { getConfig } from "@/lib/config";
import { createLogger } from "@/lib/logger";
import { ClassifiedError, backoffMs, classifyHttpError, sleep } from "@/lib/integrations/errors";
import type { Platform } from "@/lib/core/validators";

const log = createLogger("buffer");

/** Publisher is the platform-neutral publishing contract (§12, §35). */
export interface PublishRequest {
  platform: Platform;
  body: string;
  threadItems: string[];
  isThread: boolean;
  scheduledFor: Date | null;
  channelRef: string; // Buffer channel id for this platform target
}

export interface PublishResult {
  externalId: string;
  externalUrl: string;
  rawJson: string;
}

export interface Publisher {
  publish(req: PublishRequest): Promise<PublishResult>;
  probe(): Promise<{ ok: boolean; detail: string; channels?: Array<{ id: string; service: string }> }>;
}

interface GraphQLErrorEnvelope {
  errors?: Array<{ message?: string; extensions?: { code?: string } }>;
  data?: unknown;
}

function typedErrorFromEnvelope(envelope: GraphQLErrorEnvelope): ClassifiedError {
  const first = envelope.errors?.[0];
  const message = first?.message ?? "Unknown GraphQL error";
  const code = first?.extensions?.code ?? "";

  if (/unauthor|invalid.*(token|key)|auth/i.test(message) || code === "UNAUTHORIZED")
    return new ClassifiedError(`Buffer auth failed: ${message}`, "USER_ACTION_REQUIRED");
  if (/rate.?limit|too many/i.test(message) || code === "RATE_LIMITED")
    return new ClassifiedError(`Buffer rate limit: ${message}`, "RETRYABLE");
  if (/channel.*(disconnect|not connect)|no channel/i.test(message) || code === "CHANNEL_STATE")
    return new ClassifiedError(`Buffer channel problem: ${message}`, "USER_ACTION_REQUIRED");
  return new ClassifiedError(`Buffer GraphQL error: ${message}`, "RETRYABLE");
}

async function gql<T>(
  query: string,
  variables: Record<string, unknown>,
  maxAttempts = 3,
): Promise<T> {
  const cfg = getConfig();
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(cfg.bufferGraphqlUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.bufferToken}`,
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!res.ok) {
        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("retry-after") ?? "0");
          throw new ClassifiedError(
            "Buffer rate limited (429).",
            "RETRYABLE",
            retryAfter > 0 ? retryAfter * 1000 : undefined,
          );
        }
        const body = await res.text().catch(() => "");
        throw classifyHttpError(res.status, body);
      }

      const envelope = (await res.json()) as GraphQLErrorEnvelope;
      if (envelope.errors?.length) throw typedErrorFromEnvelope(envelope);
      return envelope.data as T;
    } catch (err) {
      lastError = err;
      const kind = err instanceof ClassifiedError ? err.kind : "RETRYABLE";
      if (kind !== "RETRYABLE" || attempt === maxAttempts) break;
      const wait = err instanceof ClassifiedError && err.retryAfterMs ? err.retryAfterMs : backoffMs(attempt);
      log.warn("buffer.retry", { event: "retry", attempt, waitMs: wait });
      await sleep(wait);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

const ORGANIZATIONS_QUERY = `
  query MastheadProbe {
    organization {
      id
      name
      channels { id service displayName }
    }
  }
`;

const CREATE_POST_MUTATION = `
  mutation MastheadCreatePost($input: CreatePostInput!) {
    createPost(input: $input) {
      id
      text
      scheduledAt
      url
    }
  }
`;

export class BufferPublisher implements Publisher {
  async publish(req: PublishRequest): Promise<PublishResult> {
    const text = req.isThread ? req.threadItems.join("\n\n---\n\n") : req.body;
    if (!text.trim()) throw new ClassifiedError("Refusing to publish empty text.", "NON_RETRYABLE");

    const data = await gql<{
      createPost?: { id: string; url?: string | null };
    }>(CREATE_POST_MUTATION, {
      input: {
        channel: req.channelRef,
        text,
        scheduledAt: req.scheduledFor ? req.scheduledFor.toISOString() : null,
      },
    });

    const post = data.createPost;
    // HTTP 200 alone is NOT success (§35): a missing mutation payload is a failure.
    if (!post?.id) {
      throw new ClassifiedError(
        "Buffer accepted the request but returned no post id — treating as failure (state ambiguous, stopping).",
        "RETRYABLE",
      );
    }
    return {
      externalId: post.id,
      externalUrl: post.url ?? "",
      rawJson: JSON.stringify(post),
    };
  }

  async probe(): Promise<{ ok: boolean; detail: string; channels?: Array<{ id: string; service: string }> }> {
    const cfg = getConfig();
    if (!cfg.bufferToken) return { ok: false, detail: "BUFFER_ACCESS_TOKEN is not configured." };
    try {
      const data = await gql<{ organization?: { channels?: Array<{ id: string; service: string }> } }>(
        ORGANIZATIONS_QUERY,
        {},
        1,
      );
      const channels = data.organization?.channels ?? [];
      return {
        ok: true,
        detail: `Buffer reachable, ${channels.length} channel(s) found.`,
        channels,
      };
    } catch (err) {
      return { ok: false, detail: err instanceof Error ? err.message : "Unknown error" };
    }
  }
}

/** Channel ids are configuration — the mapping from platform → Buffer channel. */
export function channelRefFor(platform: Platform): string {
  const cfg = getConfig();
  const ref = platform === "X" ? process.env.BUFFER_X_CHANNEL_ID : process.env.BUFFER_THREADS_CHANNEL_ID;
  if (!ref) {
    throw new ClassifiedError(
      `No Buffer channel configured for ${platform}. Set BUFFER_${platform}_CHANNEL_ID in .env.`,
      "USER_ACTION_REQUIRED",
    );
  }
  void cfg;
  return ref;
}
