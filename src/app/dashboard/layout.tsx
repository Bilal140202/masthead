"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  PenSquare,
  CalendarDays,
  BarChart3,
  Settings2,
  LogOut,
  Power,
  Github,
  Newspaper,
} from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/review", label: "Review queue", icon: PenSquare },
  { href: "/dashboard/calendar", label: "Scheduled", icon: CalendarDays },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/settings", label: "Settings", icon: Settings2 },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [publishing, setPublishing] = useState<boolean | null>(null);

  const refreshKill = useCallback(() => {
    fetch("/api/ops/kill-switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((r) => r.json())
      .then((d) => setPublishing(d.enabled))
      .catch(() => null);
  }, []);

  useEffect(() => {
    fetch("/api/auth/session").then((r) => r.json()).then((d) => {
      if (!d.user) router.replace("/login");
      else setEmail(d.user.email);
    }).catch(() => router.replace("/login"));
    refreshKill();
  }, [router, refreshKill]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  const togglePublishing = async () => {
    if (publishing === null) return;
    const res = await fetch("/api/ops/kill-switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !publishing }),
    });
    const d = await res.json();
    setPublishing(d.enabled);
    refreshKill();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F3]">
      <header className="sticky top-0 z-40 border-b border-black/10 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-[#191613] font-editorial text-sm font-bold text-white">M</span>
            <span className="font-editorial text-lg font-bold max-sm:hidden">Masthead</span>
          </Link>
          <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
            {NAV.map((n) => {
              const active = n.href === "/dashboard" ? pathname === n.href : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm transition ${
                    active ? "bg-[#191613] text-white" : "text-neutral-600 hover:bg-black/5"
                  }`}
                >
                  <n.icon className="h-4 w-4" />
                  <span className="max-sm:hidden">{n.label}</span>
                </Link>
              );
            })}
          </nav>
          <button
            onClick={togglePublishing}
            title="Global kill switch (§42)"
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${
              publishing === false
                ? "bg-red-100 text-red-700 hover:bg-red-200"
                : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span className="max-sm:hidden">
              Publishing {publishing === null ? "…" : publishing ? "ON" : "OFF"}
            </span>
          </button>
          <span className="hidden text-xs text-neutral-400 md:inline">{email}</span>
          <Button variant="ghost" size="icon" onClick={logout} title="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="border-t border-black/10 py-4 text-center text-xs text-neutral-400">
        Self-hosted · No telemetry · <a className="underline hover:text-neutral-600" href="https://github.com/Bilal140202/masthead" target="_blank" rel="noreferrer"><Github className="mr-1 inline h-3 w-3" />Source</a>
      </footer>
    </div>
  );
}
