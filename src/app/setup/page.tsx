"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ShieldCheck } from "lucide-react";

export default function SetupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch("/api/setup")
      .then((r) => r.json())
      .then((d: { needsSetup?: boolean }) => {
        if (!d.needsSetup) router.replace("/login");
      })
      .catch(() => null);
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Setup failed.");
      return;
    }
    setDone(true);
    setTimeout(() => router.replace("/login"), 1200);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F3] px-4">
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-8 shadow-xl shadow-black/5">
        <div className="mb-1 flex items-center gap-2 text-[#C2402A]">
          <ShieldCheck className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-[0.18em]">First run</span>
        </div>
        <h1 className="font-editorial text-2xl font-bold">Create your admin account</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-neutral-500">
          This is the only time this screen appears. Credentials are stored hashed
          (bcrypt) in your own database — never in images, never sent anywhere.
        </p>
        {done ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Admin created. Redirecting to sign-in…
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Admin email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="text-xs text-neutral-400">Min 10 chars, mixed case and/or numbers.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirm password</Label>
              <Input id="confirm" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <Button type="submit" disabled={busy} className="w-full bg-[#191613] hover:bg-black">
              {busy ? "Creating…" : "Create admin"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
