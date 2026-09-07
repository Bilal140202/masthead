/**
 * DISCORD NOTIFIER (§36) — optional, fire-and-forget, never the source of truth.
 * A Discord outage must NOT stop publishing: all sends are best-effort with a
 * short timeout and every error swallowed + logged.
 */
import { getConfig } from "@/lib/config";
import { createLogger } from "@/lib/logger";

const log = createLogger("discord");

export type NoticeKind =
  | "APPROVAL_REQUESTED"
  | "PUBLISHED"
  | "PUBLISH_FAILED"
  | "SYSTEM_ALERT"
  | "WEEKLY_REPORT";

export async function notify(
  kind: NoticeKind,
  fields: { title: string; description?: string; url?: string; level?: "info" | "warn" | "error" },
): Promise<void> {
  const cfg = getConfig();
  if (!cfg.discordWebhookUrl) return; // optional provider — degrade silently

  const color = fields.level === "error" ? 0xE74C3C : fields.level === "warn" ? 0xE67E22 : 0x2ECC71;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    await fetch(cfg.discordWebhookUrl, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: `${cfg.appName}`,
        embeds: [
          {
            title: `[${kind}] ${fields.title}`.slice(0, 250),
            description: fields.description?.slice(0, 3_000) ?? "",
            color,
            ...(fields.url ? { url: fields.url } : {}),
            timestamp: new Date().toISOString(),
            footer: { text: `${cfg.appName} v${cfg.appVersion} — self-hosted` },
          },
        ],
      }),
    });
  } catch (err) {
    // NEVER propagate: notifications are not worth a crashed pipeline.
    log.warn("discord.send_failed", {
      event: "send_failed",
      noticeKind: kind,
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    clearTimeout(timer);
  }
}
