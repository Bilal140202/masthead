"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function LoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    fetch("/api/setup")
      .then((r) => r.json())
      .then((d: { needsSetup?: boolean }) => {
        if (d.needsSetup) router.replace("/setup");
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Login failed.");
      return;
    }
    router.replace(params.get("next") || "/dashboard");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F3] px-4">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#191613] font-editorial text-lg font-bold text-[#FAF8F3]">M</span>
        <span className="font-editorial text-2xl font-bold">Masthead</span>
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-black/10 bg-white p-7 shadow-xl shadow-black/5">
        <h1 className="font-editorial text-2xl font-bold">Sign in</h1>
        <p className="mt-1.5 text-sm text-neutral-500">Your editorial desk awaits.</p>
        {checking ? (
          <div className="mt-6 h-24 animate-pulse rounded-xl bg-neutral-100" />
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="username" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
            <Button type="submit" disabled={busy} className="w-full bg-[#191613] hover:bg-black">
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        )}
      </div>
      <p className="mt-6 max-w-sm text-center text-xs leading-relaxed text-neutral-400">
        Sessions are revocable, brute-force is throttled, and your credentials never
        leave this server.
      </p>
    </div>
  );
}
