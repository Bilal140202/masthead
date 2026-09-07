/**
 * KILL SWITCH (§42) — PUBLISHING_ENABLED.
 * When disabled: research/generation/analytics allowed, publishing BLOCKED.
 * Checked IMMEDIATELY before publication, never cached for long.
 */
import { db } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { fromJson } from "@/lib/json";

export interface KillSwitchStatus {
  enabled: boolean;
  sources: { env: boolean; runtime: boolean };
}

export async function getKillSwitch(): Promise<KillSwitchStatus> {
  const cfg = getConfig();
  const setting = await db.appSetting.findUnique({ where: { key: "publishing_enabled" } });
  const runtime = setting ? fromJson<boolean>(setting.value, true) : true;
  return {
    enabled: cfg.publishingEnabledEnv && runtime,
    sources: { env: cfg.publishingEnabledEnv, runtime },
  };
}

export async function setKillSwitch(enabled: boolean): Promise<void> {
  await db.appSetting.upsert({
    where: { key: "publishing_enabled" },
    create: { key: "publishing_enabled", value: JSON.stringify(enabled) },
    update: { value: JSON.stringify(enabled) },
  });
}

export async function assertPublishingAllowed(): Promise<void> {
  const status = await getKillSwitch();
  if (!status.enabled) {
    throw new Error(
      "PUBLISHING_BLOCKED: the kill switch is disabled (PUBLISHING_ENABLED env and/or runtime setting). Publishing is refused.",
    );
  }
}
