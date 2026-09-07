/**
 * GET/POST /api/settings — voice profile, editorial preferences (§29).
 * Secrets are NEVER here; provider credentials live only in .env (§10).
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser, isResponse } from "@/lib/auth/guard";
import { DEFAULT_VOICE, parseVoiceConfig, serializeVoiceConfig, voiceConfigSchema } from "@/lib/core/voice";
import { fromJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;

  let profile = await db.voiceProfile.findFirst({ where: { isDefault: true } });
  if (!profile) {
    profile = await db.voiceProfile.create({
      data: { name: "default", isDefault: true, configJson: serializeVoiceConfig(DEFAULT_VOICE) },
    });
  }

  const prefs = await db.editorialPreference.findMany();
  const prefMap = Object.fromEntries(prefs.map((p) => [p.key, fromJson<unknown>(p.valueJson, null)]));

  return NextResponse.json({
    voice: { id: profile.id, name: profile.name, config: parseVoiceConfig(profile.configJson), memoryCount: fromJson<unknown[]>(profile.memoryJson, []).length },
    preferences: prefMap,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (isResponse(auth)) return auth;

  const body = (await req.json().catch(() => ({}))) as { voice?: Record<string, unknown>; preferences?: Record<string, unknown> };

  if (body.voice) {
    const parsed = voiceConfigSchema.safeParse(body.voice);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid voice configuration.", issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 });
    }
    const profile = await db.voiceProfile.findFirst({ where: { isDefault: true } });
    if (profile) {
      await db.voiceProfile.update({ where: { id: profile.id }, data: { configJson: serializeVoiceConfig(parsed.data) } });
    } else {
      await db.voiceProfile.create({ data: { name: "default", isDefault: true, configJson: serializeVoiceConfig(parsed.data) } });
    }
  }

  if (body.preferences && typeof body.preferences === "object") {
    for (const [key, value] of Object.entries(body.preferences)) {
      if (!/^[a-z_]{1,40}$/.test(key)) continue;
      await db.editorialPreference.upsert({
        where: { key },
        create: { key, valueJson: JSON.stringify(value) },
        update: { valueJson: JSON.stringify(value) },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
