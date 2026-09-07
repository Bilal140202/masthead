"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { Loader2, PlugZap, Save, ShieldCheck } from "lucide-react";

interface VoiceConfig {
  tone: string;
  sentence_length: string;
  vocabulary: string;
  humor: string;
  directness: number;
  technical_depth: number;
  opinion_strength: number;
  emoji_usage: string;
  hashtag_usage: string;
  hook_preferences: string[];
  ending_preferences: string[];
  forbidden_patterns: string[];
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [voice, setVoice] = useState<VoiceConfig | null>(null);
  const [memoryCount, setMemoryCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });

  const load = useCallback(() => {
    fetch("/api/settings").then((r) => r.json()).then((d) => {
      if (d.voice) {
        setVoice(d.voice.config);
        setMemoryCount(d.voice.memoryCount ?? 0);
      }
    }).catch(() => null);
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveVoice = async () => {
    if (!voice) return;
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice }),
    });
    const d = await res.json();
    setSaving(false);
    toast({
      title: res.ok ? "Voice saved" : "Invalid voice config",
      description: res.ok ? "Future drafts will use it." : (d.issues ?? [d.error]).join(" · "),
      variant: res.ok ? "default" : "destructive",
    });
  };

  const testIntegration = async (target: string) => {
    setTesting(target);
    try {
      const res = await fetch("/api/ops/test-integration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const d = await res.json();
      toast({ title: `${target}: ${d.ok ? "OK" : "FAILED"}`, description: d.detail ?? d.error ?? "" });
    } finally {
      setTesting("");
    }
  };

  const changePassword = async () => {
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pw),
    });
    const d = await res.json();
    toast({ title: res.ok ? "Password changed" : "Failed", description: d.note ?? d.error ?? "", variant: res.ok ? "default" : "destructive" });
    if (res.ok) setTimeout(() => window.location.assign("/login"), 1200);
  };

  if (!voice) return <div className="h-64 animate-pulse rounded-2xl bg-black/5" />;

  const set = (patch: Partial<VoiceConfig>) => setVoice({ ...voice, ...patch });
  const list = (v: string[]) => v.join("\n");
  const parse = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Voice, integrations and account. Provider keys live in your <code className="rounded bg-black/5 px-1">.env</code> — never here, never in the database.
        </p>
      </div>

      {/* Integrations */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><PlugZap className="h-4 w-4" /> Integrations (probe without exposing secrets)</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[
            { id: "nvidia", label: "NVIDIA NIM (AI)" },
            { id: "buffer", label: "Buffer (publishing)" },
            { id: "discord", label: "Discord (notifications)" },
          ].map((t) => (
            <Button key={t.id} variant="outline" disabled={testing === t.id} onClick={() => testIntegration(t.id)}>
              {testing === t.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Test {t.label}
            </Button>
          ))}
        </CardContent>
      </Card>

      {/* Voice */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between text-sm font-medium text-neutral-500">
            Voice profile
            <span className="text-xs font-normal">{memoryCount} approved-post memories</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Tone</Label>
              <Input value={voice.tone} onChange={(e) => set({ tone: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Sentence length</Label>
                <select className="h-9 w-full rounded-md border border-black/15 bg-white px-2 text-sm" value={voice.sentence_length} onChange={(e) => set({ sentence_length: e.target.value })}>
                  {["short", "medium", "varied"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Vocabulary</Label>
                <select className="h-9 w-full rounded-md border border-black/15 bg-white px-2 text-sm" value={voice.vocabulary} onChange={(e) => set({ vocabulary: e.target.value })}>
                  {["plain", "technical", "mixed"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Humor</Label>
                <select className="h-9 w-full rounded-md border border-black/15 bg-white px-2 text-sm" value={voice.humor} onChange={(e) => set({ humor: e.target.value })}>
                  {["none", "dry", "playful"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Emoji usage</Label>
                <select className="h-9 w-full rounded-md border border-black/15 bg-white px-2 text-sm" value={voice.emoji_usage} onChange={(e) => set({ emoji_usage: e.target.value })}>
                  {["none", "rare", "moderate"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
            </div>
            {([
              ["directness", "Directness"],
              ["technical_depth", "Technical depth"],
              ["opinion_strength", "Opinion strength"],
            ] as const).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}: {voice[key].toFixed(2)}</Label>
                <Slider value={[voice[key]]} min={0} max={1} step={0.05} onValueChange={(v) => set({ [key]: v[0] } as Partial<VoiceConfig>)} />
              </div>
            ))}
          </div>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Hook preferences (one per line)</Label>
              <Textarea value={list(voice.hook_preferences)} onChange={(e) => set({ hook_preferences: parse(e.target.value) })} className="min-h-20" />
            </div>
            <div className="space-y-1.5">
              <Label>Ending preferences (one per line)</Label>
              <Textarea value={list(voice.ending_preferences)} onChange={(e) => set({ ending_preferences: parse(e.target.value) })} className="min-h-20" />
            </div>
            <div className="space-y-1.5">
              <Label>Forbidden patterns (one per line)</Label>
              <Textarea value={list(voice.forbidden_patterns)} onChange={(e) => set({ forbidden_patterns: parse(e.target.value) })} className="min-h-20" />
            </div>
          </div>
          <div className="lg:col-span-2">
            <Button onClick={saveVoice} disabled={saving} className="bg-[#191613] hover:bg-black">
              <Save className="mr-1.5 h-4 w-4" /> {saving ? "Saving…" : "Save voice profile"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Account */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-neutral-500"><ShieldCheck className="h-4 w-4" /> Account & security</CardTitle></CardHeader>
        <CardContent className="grid max-w-xl gap-3">
          <div className="space-y-1.5">
            <Label>Current password</Label>
            <Input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>New password</Label>
            <Input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <p className="text-xs text-neutral-400">Changing your password revokes every session immediately.</p>
          </div>
          <Button variant="outline" onClick={changePassword} disabled={!pw.current || !pw.next}>Change password</Button>
        </CardContent>
      </Card>
    </div>
  );
}
