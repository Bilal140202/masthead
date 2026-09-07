"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Check,
  Copy,
  Github,
  GitBranch,
  ShieldCheck,
  Server,
  KeyRound,
  Database,
  XCircle,
  PenLine,
  Search,
  Users,
  CalendarClock,
  BarChart3,
  Power,
  ArrowRight,
  Star,
  Lock,
} from "lucide-react";

const ACCENT = "#C2402A";

function fadeUp(delay = 0) {
  return {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-80px" },
    transition: { duration: 0.55, delay, ease: [0.21, 0.47, 0.32, 0.98] as const },
  };
}

function QuickstartTerminal() {
  const [copied, setCopied] = useState(false);
  const lines = [
    "git clone https://github.com/Bilal140202/masthead.git",
    "cd masthead && cp .env.example .env",
    "nano .env   # your keys: NVIDIA, Buffer, Discord",
    "docker compose up -d",
    "open http://localhost:3000",
  ];
  const copy = async () => {
    await navigator.clipboard.writeText(lines.slice(0, 4).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-[#14110D] shadow-2xl shadow-black/30">
      <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
          <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
          <span className="h-3 w-3 rounded-full bg-[#28C840]" />
        </div>
        <span className="font-mono text-xs text-neutral-500">bash — your server</span>
        <button
          onClick={copy}
          aria-label="Copy quickstart commands"
          className="text-neutral-400 transition hover:text-white"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
      <div className="space-y-2.5 p-5 font-mono text-[13px] leading-relaxed sm:text-sm">
        {lines.map((l, i) => (
          <div key={i} className="flex gap-2">
            <span className="select-none text-[#C2402A]">$</span>
            <span className={l.startsWith("open") ? "text-emerald-300" : "text-neutral-200"}>
              {l.startsWith("open") ? l.replace("open ", "→ ") : l}
            </span>
          </div>
        ))}
        <div className="flex gap-2">
          <span className="select-none text-[#C2402A]">$</span>
          <span className="inline-block h-4 w-2 animate-pulse bg-neutral-300 align-middle" />
        </div>
      </div>
    </div>
  );
}

const PIPELINE = [
  { icon: Search, title: "Research", desc: "Finds things worth an original opinion — with a claim ledger, never fabricated facts." },
  { icon: PenLine, title: "Draft", desc: "Platform-native variants for X and Threads, written in your configured voice." },
  { icon: Users, title: "Critique", desc: "Ten independent critics. Anti-slop, originality, factuality, platform fit. Code decides." },
  { icon: ShieldCheck, title: "You approve", desc: "Version-specific human approval. Version 5 is never approved by signing off version 4." },
  { icon: CalendarClock, title: "Schedule", desc: "Durable schedules survive restarts, crashes and provider outages." },
  { icon: BarChart3, title: "Publish + learn", desc: "Idempotent outbox publishing through Buffer, with metric snapshots over time." },
];

const FEATURES = [
  { icon: Database, title: "Claim ledger", desc: "Every factual claim carries a source URL, evidence and confidence. FACT claims without sources never reach review." },
  { icon: Search, title: "Originality engine", desc: "Near-duplicate, repeated-angle and hook-reuse detection across your publishing history." },
  { icon: PenLine, title: "Voice engine", desc: "Tone, sentence length, humor, directness, forbidden patterns. Approved posts become voice memory." },
  { icon: XCircle, title: "Anti-slop engine", desc: "Kills fake enthusiasm, forced CTAs, engagement bait and generic AI intros — deterministically." },
  { icon: Users, title: "10-critic quality gate", desc: "LLM critics provide evidence; application code makes the pass/fail decision. Fail-closed." },
  { icon: ShieldCheck, title: "Human approval", desc: "No publishing without explicit, version-specific, timestamped human approval. Absolutely." },
  { icon: Power, title: "Kill switch", desc: "PUBLISHING_ENABLED=false blocks publishing everywhere, checked at the moment of publication." },
  { icon: Lock, title: "Idempotent outbox", desc: "Deterministic (post + version + platform) keys. Duplicates are impossible, even after crashes." },
  { icon: Server, title: "PostgreSQL + Redis", desc: "Everything persisted. The scheduler survives reboots; queues recover from worker crashes." },
  { icon: KeyRound, title: "Your keys only", desc: "NVIDIA NIM, Buffer, Discord — configured by you in .env. Nothing is ever sent to us." },
  { icon: GitBranch, title: "doctor & backups", desc: "One command diagnoses your install. Backup, restore and verification scripts included." },
  { icon: Star, title: "MIT open source", desc: "Audit every line. Fork it, extend it, self-host it forever. No phone-home, ever." },
];

const FAQS = [
  {
    q: "Is anything sent to the project owner?",
    a: "No. There is no telemetry, no analytics callback, no license phone-home, no centralized anything. Your installation talks only to the providers you configure (NVIDIA NIM for AI, Buffer for publishing, Discord if you enable notifications). You can verify this in the source — that is the point of open source.",
  },
  {
    q: "Can it publish without my approval?",
    a: "No. Approval is a hard, version-specific gate in application code — not a prompt. If version 4 is approved and version 5 is generated, version 5 is NOT approved. The publish pipeline re-verifies approval state immediately before every provider call, and the kill switch can block everything at any time.",
  },
  {
    q: "What do I need to run it?",
    a: "Any Linux machine with Docker — a ~$6 VPS, an Oracle Cloud free tier box, or a home server is enough. AI inference runs on NVIDIA NIM in the cloud, so no GPU is required locally. PostgreSQL and Redis ship in the compose stack.",
  },
  {
    q: "Why Buffer instead of direct X/Threads APIs?",
    a: "Buffer's GraphQL API handles multi-platform scheduling, per-channel credentials and rate limits behind one adapter, so Masthead's publishing code stays small and auditable. The Publisher interface is isolated — you can swap in a direct API implementation without touching the rest of the system.",
  },
  {
    q: "What stops the AI from embarrassing me?",
    a: "Layered defense: deterministic anti-slop rules, an originality engine, a claim ledger that refuses unsourced FACT claims, ten independent critics with fail-closed policy decisions, deterministic platform validators (the LLM never counts characters), and finally — you. Nothing publishes without a human.",
  },
  {
    q: "How do updates work?",
    a: "git pull, docker compose pull && docker compose build, then database migrations run automatically on start, followed by health checks. Versioned migrations mean releases never ask you to hand-edit tables.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#191613]">
      {/* ── Nav ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-black/10 bg-[#FAF8F3]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#191613] font-editorial text-lg font-bold text-[#FAF8F3]">
              M
            </span>
            <span className="font-editorial text-xl font-bold tracking-tight">Masthead</span>
            <Badge variant="outline" className="ml-1 hidden border-[#C2402A]/40 text-[11px] text-[#C2402A] sm:inline-flex">
              v1.0
            </Badge>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-neutral-600 md:flex">
            <a href="#how" className="transition hover:text-[#191613]">How it works</a>
            <a href="#features" className="transition hover:text-[#191613]">Features</a>
            <a href="#architecture" className="transition hover:text-[#191613]">Architecture</a>
            <a href="#faq" className="transition hover:text-[#191613]">FAQ</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <a
              href="https://github.com/Bilal140202/masthead"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#191613] px-3.5 text-sm font-medium text-white transition hover:bg-black"
            >
              <Github className="h-4 w-4" />
              <span className="hidden sm:inline">Star on GitHub</span>
              <span className="sm:hidden">Star</span>
            </a>
            <Link
              href="/dashboard"
              className="hidden h-9 items-center rounded-lg border border-black/15 px-3.5 text-sm font-medium transition hover:border-black/40 sm:inline-flex"
            >
              Live demo
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 20% 10%, rgba(194,64,42,0.08), transparent 40%), radial-gradient(circle at 85% 20%, rgba(25,22,19,0.06), transparent 45%)",
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-28 lg:pt-24">
            <motion.div {...fadeUp(0)}>
              <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-black/10 bg-white/70 px-3.5 py-1.5 text-xs font-medium text-neutral-600">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Open source · Self-hosted · No telemetry · MIT
              </div>
              <h1 className="font-editorial text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
                Your AI editorial desk.
                <br />
                <span className="text-[#C2402A]">Your server.</span> Your keys.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-neutral-600">
                Masthead researches, drafts, quality-checks and schedules social
                posts with AI — then stops and waits for you.{" "}
                <strong className="font-semibold text-[#191613]">
                  Nothing publishes without your explicit approval.
                </strong>{" "}
                Clone the repo, add your own keys, run it on a $6 VPS.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#quickstart"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#191613] px-6 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-black"
                >
                  Get started in 5 minutes
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="https://github.com/Bilal140202/masthead"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-black/15 bg-white/60 px-6 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-black/40"
                >
                  <Star className="h-4 w-4 text-[#C2402A]" />
                  Star the repo
                </a>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-neutral-500">
                {["No SaaS backend", "No central database", "No hidden callbacks", "No usage tracking"].map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C2402A]" />
                    {t}
                  </span>
                ))}
              </div>
            </motion.div>
            <motion.div {...fadeUp(0.15)}>
              <QuickstartTerminal />
            </motion.div>
          </div>
        </section>

        {/* ── Pipeline ────────────────────────────────────────────────────── */}
        <section id="how" className="border-y border-black/10 bg-white/60 py-20 lg:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div {...fadeUp()} className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C2402A]">The pipeline</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                AI does the drafting. You hold the pen that matters.
              </h2>
              <p className="mt-4 text-neutral-600">
                Six stages, one hard rule: the machine never publishes alone.
              </p>
            </motion.div>
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {PIPELINE.map((s, i) => (
                <motion.div
                  key={s.title}
                  {...fadeUp(i * 0.07)}
                  className="group relative rounded-2xl border border-black/10 bg-[#FAF8F3] p-6 transition hover:-translate-y-1 hover:border-[#C2402A]/40 hover:shadow-xl hover:shadow-black/5"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#191613] text-white transition group-hover:bg-[#C2402A]">
                      <s.icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-xs text-neutral-400">0{i + 1}</span>
                  </div>
                  <h3 className="font-editorial text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">{s.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Features ────────────────────────────────────────────────────── */}
        <section id="features" className="py-20 lg:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div {...fadeUp()} className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C2402A]">Everything included</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                Engineered like it publishes to your reputation. Because it does.
              </h2>
            </motion.div>
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f, i) => (
                <motion.div
                  key={f.title}
                  {...fadeUp((i % 4) * 0.06)}
                  className="rounded-2xl border border-black/10 bg-white/70 p-5 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-black/5"
                >
                  <f.icon className="mb-3 h-5 w-5 text-[#C2402A]" />
                  <h3 className="text-[15px] font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-600">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Architecture ────────────────────────────────────────────────── */}
        <section id="architecture" className="border-y border-black/10 bg-[#14110D] py-20 text-neutral-300 lg:py-28">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
            <motion.div {...fadeUp()}>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C2402A]">Architecture</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Five containers. One command. Zero dependencies on us.
              </h2>
              <p className="mt-4 leading-relaxed text-neutral-400">
                Everything runs on your machine, on an internal Docker network. Only
                the web UI is exposed. PostgreSQL and Redis are never publicly
                reachable. The worker and scheduler are separate processes — a crash
                in one never takes down the other.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "Web/API — Next.js dashboard, review queue, approvals, settings",
                  "Worker — research, drafting, critics, publishing (BullMQ)",
                  "Scheduler — durable DB-backed schedules, retries, weekly reports",
                  "PostgreSQL — every draft, claim, approval and metric snapshot",
                  "Redis/Valkey — queue transport with stalled-job recovery",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C2402A]" />
                    {t}
                  </li>
                ))}
              </ul>
            </motion.div>
            <motion.div {...fadeUp(0.12)}>
              <pre className="overflow-x-auto rounded-2xl border border-neutral-800 bg-[#0D0B08] p-6 font-mono text-[12.5px] leading-relaxed text-neutral-300">
{`  you@vps:~$  docker compose ps
  NAME        STATUS          PORTS
  web         Up (healthy)    0.0.0.0:3000->3000
  worker      Up (healthy)    internal
  scheduler   Up (healthy)    internal
  postgres    Up (healthy)    internal only
  redis       Up (healthy)    internal only

  web  ──▶ postgres      web  ──▶ redis ──▶ worker
                             ▲                │
                          scheduler ──────────┘
                                          │
                    NVIDIA NIM ◀──────────┤
                    Buffer  ◀─────────────┤ (publishing)
                    Discord ◀─────────────┘ (optional alerts)`}
              </pre>
            </motion.div>
          </div>
        </section>

        {/* ── Quickstart ──────────────────────────────────────────────────── */}
        <section id="quickstart" className="py-20 lg:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div {...fadeUp()} className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C2402A]">Quickstart</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                From clone to first review in five minutes
              </h2>
            </motion.div>
            <div className="mt-14 grid gap-8 lg:grid-cols-2">
              {[
                {
                  n: 1,
                  title: "Clone & configure",
                  code: "git clone https://github.com/Bilal140202/masthead.git\ncd masthead\ncp .env.example .env\nnano .env",
                  body: "Set NVIDIA_API_KEY (AI), BUFFER_ACCESS_TOKEN (publishing), APP_SECRET, and optionally Discord. Every key is yours.",
                },
                {
                  n: 2,
                  title: "Launch the stack",
                  code: "docker compose up -d\ndocker compose exec web bun run db:migrate",
                  body: "Five containers come up with healthchecks. Migrations are versioned and automatic on startup.",
                },
                {
                  n: 3,
                  title: "Create your admin & verify",
                  code: "docker compose exec web bun run scripts/doctor\n# then open http://localhost:3000 → setup",
                  body: "doctor reports PASS/WARN/FAIL for every subsystem with remediation hints. Create the admin in the browser — never baked into images.",
                },
                {
                  n: 4,
                  title: "Run the pipeline",
                  code: "Dashboard → Run research\n# review → approve → schedule → publish",
                  body: "The pipeline stops at your review queue. Approve, iterate with instructions, schedule — or hit the kill switch anytime.",
                },
              ].map((step, i) => (
                <motion.div key={step.n} {...fadeUp(i * 0.08)} className="flex gap-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#191613] font-editorial font-bold text-white">
                    {step.n}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-editorial text-xl font-bold">{step.title}</h3>
                    <pre className="mt-3 overflow-x-auto rounded-xl border border-black/10 bg-[#14110D] p-4 font-mono text-[12.5px] leading-relaxed text-neutral-200">
                      {step.code}
                    </pre>
                    <p className="mt-3 text-sm leading-relaxed text-neutral-600">{step.body}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Safety strip ────────────────────────────────────────────────── */}
        <section className="border-y border-black/10 bg-white/60 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-8 md:grid-cols-3">
              {[
                {
                  icon: Power,
                  title: "The kill switch",
                  body: "PUBLISHING_ENABLED=false blocks every publish path, checked immediately before each provider call — research and drafting keep working.",
                },
                {
                  icon: ShieldCheck,
                  title: "Emergency stop by design",
                  body: "Ambiguous provider state, failed validation or an exhausted retry budget blocks the post instead of guessing. Fail-closed, always.",
                },
                {
                  icon: Lock,
                  title: "Secrets stay secrets",
                  body: "Credentials live in your .env and are read server-side only. Structured logs redact keys, tokens and cookies automatically.",
                },
              ].map((s, i) => (
                <motion.div key={s.title} {...fadeUp(i * 0.08)}>
                  <s.icon className="mb-3 h-6 w-6 text-[#C2402A]" />
                  <h3 className="font-editorial text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">{s.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ─────────────────────────────────────────────────────────── */}
        <section id="faq" className="py-20 lg:py-28">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <motion.div {...fadeUp()} className="text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C2402A]">FAQ</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold tracking-tight sm:text-4xl">
                The questions everyone asks
              </h2>
            </motion.div>
            <motion.div {...fadeUp(0.1)} className="mt-10">
              <Accordion type="single" collapsible className="space-y-3">
                {FAQS.map((f) => (
                  <AccordionItem
                    key={f.q}
                    value={f.q}
                    className="rounded-2xl border border-black/10 bg-white/70 px-5"
                  >
                    <AccordionTrigger className="text-left font-editorial text-lg font-bold no-underline hover:no-underline">
                      {f.q}
                    </AccordionTrigger>
                    <AccordionContent className="leading-relaxed text-neutral-600">
                      {f.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </motion.div>
          </div>
        </section>

        {/* ── Final CTA ───────────────────────────────────────────────────── */}
        <section className="border-t border-black/10 bg-[#191613] py-20 text-center text-white">
          <motion.div {...fadeUp()} className="mx-auto max-w-2xl px-4">
            <h2 className="font-editorial text-3xl font-bold sm:text-4xl">
              The server is yours. The keys are yours.
              <br />
              The content is yours. <span className="text-[#C2402A]">Own it.</span>
            </h2>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a
                href="https://github.com/Bilal140202/masthead"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#C2402A] px-8 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#a93522]"
              >
                <Github className="h-4 w-4" /> Clone it on GitHub
              </a>
              <Link
                href="/dashboard"
                className="inline-flex h-12 items-center rounded-xl border border-white/25 px-8 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-white/60"
              >
                Open the dashboard
              </Link>
            </div>
          </motion.div>
        </section>
      </main>

      {/* ── Footer (sticky-bottom safe) ─────────────────────────────────── */}
      <footer className="mt-auto border-t border-black/10 bg-[#FAF8F3]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-neutral-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-[#191613] font-editorial text-xs font-bold text-white">M</span>
            <span className="font-editorial font-bold text-[#191613]">Masthead</span>
            <span>· MIT License · © 2026 Contributors</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="https://github.com/Bilal140202/masthead/issues" target="_blank" rel="noreferrer" className="hover:text-[#191613]">Issues</a>
            <a href="https://github.com/Bilal140202/masthead/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer" className="hover:text-[#191613]">Contributing</a>
            <a href="https://github.com/Bilal140202/masthead/blob/main/SECURITY.md" target="_blank" rel="noreferrer" className="hover:text-[#191613]">Security</a>
            <Link href="/dashboard" className="hover:text-[#191613]">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
