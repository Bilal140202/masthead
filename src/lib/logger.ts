/**
 * Structured logger (§47). JSON lines on stdout.
 * Never log secrets: pass values through redact() when unsure, and NEVER place
 * credentials in the context object at call sites.
 */

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

const LEVELS: Record<LogLevel, number> = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 };
const minLevel: number =
  LEVELS[(process.env.LOG_LEVEL as LogLevel) ?? "INFO"] ?? LEVELS.INFO;

const SECRET_KEY_RE =
  /(key|token|secret|password|authorization|cookie|webhook)/i;

export function redact(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SECRET_KEY_RE.test(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = redact(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export interface LogContext {
  service?: string;
  jobId?: string;
  postId?: string;
  event?: string;
  [key: string]: unknown;
}

function emit(level: LogLevel, service: string, event: string, ctx: LogContext = {}) {
  if (LEVELS[level] < minLevel) return;
  const { service: _s, jobId, postId, event: _e, ...rest } = ctx;
  const line = {
    ts: new Date().toISOString(),
    level,
    service,
    event,
    ...(jobId ? { jobId } : {}),
    ...(postId ? { postId } : {}),
    ...redact(rest),
  };
  const serialized = JSON.stringify(line);
  if (level === "ERROR") console.error(serialized);
  else console.log(serialized);
}

export function createLogger(service: string) {
  return {
    debug: (event: string, ctx?: LogContext) => emit("DEBUG", service, event, ctx),
    info: (event: string, ctx?: LogContext) => emit("INFO", service, event, ctx),
    warn: (event: string, ctx?: LogContext) => emit("WARN", service, event, ctx),
    error: (event: string, ctx?: LogContext) => emit("ERROR", service, event, ctx),
  };
}

export type Logger = ReturnType<typeof createLogger>;
