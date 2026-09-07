/**
 * Central configuration — the single source of truth for environment reading.
 * Validates on startup and reports capability status without ever exposing secrets.
 * Imported by the web app, the worker and the scheduler (keep deps light).
 */

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}
function int(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}
function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  return ["1", "true", "yes", "on"].includes(v.toLowerCase());
}

export interface MastheadConfig {
  appName: string;
  appVersion: string;
  env: string;
  appUrl: string;
  appSecret: string;
  databaseUrl: string;
  redisUrl: string;
  // Providers
  nvidiaApiKey: string;
  nimBaseUrl: string;
  models: {
    research: string;
    writer: string;
    critic: string;
    analytics: string;
    embedding: string;
  };
  bufferToken: string;
  bufferGraphqlUrl: string;
  discordWebhookUrl: string;
  discordBotToken: string;
  // Kill switch & safety
  publishingEnabledEnv: boolean;
  // Limits (resource protection, §51)
  limits: {
    maxConcurrentJobs: number;
    maxQueueSize: number;
    maxPostsPerRun: number;
    maxIterationsPerPost: number;
    maxJobAttempts: number;
    maxOutboxAttempts: number;
    aiMaxOutputTokens: number;
    aiTimeoutMs: number;
    maxLoginAttemptsPerWindow: number;
    loginWindowMs: number;
    maxDailyPublications: number;
    maxResearchItemsPerRun: number;
  };
  // Auth
  sessionTtlMs: number;
  timezone: string;
}

let cached: MastheadConfig | null = null;

export function getConfig(): MastheadConfig {
  if (cached) return cached;
  cached = {
    appName: str("APP_NAME", "Masthead"),
    appVersion: str("APP_VERSION", "1.0.0"),
    env: str("NODE_ENV", "development"),
    appUrl: str("APP_URL", "http://localhost:3000"),
    appSecret: str("APP_SECRET", ""),
    databaseUrl: str("DATABASE_URL", ""),
    redisUrl: str("REDIS_URL", "redis://localhost:6379"),
    nvidiaApiKey: str("NVIDIA_API_KEY", ""),
    nimBaseUrl: str("NIM_BASE_URL", "https://integrate.api.nvidia.com/v1"),
    models: {
      research: str("NIM_MODEL_RESEARCH", "meta/llama-3.3-70b-instruct"),
      writer: str("NIM_MODEL_WRITER", "meta/llama-3.3-70b-instruct"),
      critic: str("NIM_MODEL_CRITIC", "meta/llama-3.3-70b-instruct"),
      analytics: str("NIM_MODEL_ANALYTICS", "meta/llama-3.3-70b-instruct"),
      embedding: str("NIM_MODEL_EMBEDDING", "nvidia/nv-embedqa-e5-v5"),
    },
    bufferToken: str("BUFFER_ACCESS_TOKEN", ""),
    bufferGraphqlUrl: str("BUFFER_GRAPHQL_URL", "https://api.buffer.com/graphql"),
    discordWebhookUrl: str("DISCORD_WEBHOOK_URL", ""),
    discordBotToken: str("DISCORD_BOT_TOKEN", ""),
    publishingEnabledEnv: bool("PUBLISHING_ENABLED", true),
    limits: {
      maxConcurrentJobs: int("MAX_CONCURRENT_JOBS", 2),
      maxQueueSize: int("MAX_QUEUE_SIZE", 100),
      maxPostsPerRun: int("MAX_POSTS_PER_RUN", 3),
      maxIterationsPerPost: int("MAX_ITERATIONS_PER_POST", 5),
      maxJobAttempts: int("MAX_JOB_ATTEMPTS", 3),
      maxOutboxAttempts: int("MAX_OUTBOX_ATTEMPTS", 5),
      aiMaxOutputTokens: int("AI_MAX_OUTPUT_TOKENS", 2048),
      aiTimeoutMs: int("AI_TIMEOUT_MS", 60_000),
      maxLoginAttemptsPerWindow: int("MAX_LOGIN_ATTEMPTS", 10),
      loginWindowMs: int("LOGIN_WINDOW_MS", 15 * 60_000),
      maxDailyPublications: int("MAX_DAILY_PUBLICATIONS", 20),
      maxResearchItemsPerRun: int("MAX_RESEARCH_ITEMS_PER_RUN", 8),
    },
    sessionTtlMs: int("SESSION_TTL_HOURS", 24 * 7) * 3_600_000,
    timezone: str("TZ", "UTC"),
  };
  return cached;
}

export type ProviderStatus = "ok" | "missing" | "disabled";

export interface CapabilityReport {
  [key: string]: { status: ProviderStatus; required: boolean; note: string };
}

/** Report provider configuration status WITHOUT ever returning secret values (§46, §52). */
export function getCapabilityReport(): CapabilityReport {
  const c = getConfig();
  return {
    database: {
      status: c.databaseUrl ? "ok" : "missing",
      required: true,
      note: "PostgreSQL (production) or SQLite (demo profile)",
    },
    queue: {
      status: "unknown", // filled by live probe in health/doctor
      required: true,
      note: "Redis/Valkey via REDIS_URL",
    },
    nvidia: {
      status: c.nvidiaApiKey ? "ok" : "missing",
      required: true,
      note: "NVIDIA NIM — research, writing, critique and analytics",
    },
    buffer: {
      status: c.bufferToken ? "ok" : "missing",
      required: false,
      note: "Buffer GraphQL — scheduled publishing to X and Threads",
    },
    discord: {
      status: c.discordWebhookUrl || c.discordBotToken ? "ok" : "missing",
      required: false,
      note: "Optional notifications",
    },
    appSecret: {
      status: c.appSecret ? "ok" : "missing",
      required: true,
      note: "APP_SECRET signs sessions — set a long random string",
    },
  };
}

/** True only when ALL hard requirements are present. */
export function isCoreConfigured(): boolean {
  const r = getCapabilityReport();
  return ["database", "nvidia", "appSecret"].every((k) => r[k].status === "ok");
}
