import type { Metadata } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-editorial",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Masthead — The open-source, self-hosted AI editorial desk for social publishing",
  description:
    "Clone it, add your own API keys, run it on your own server. Masthead researches, drafts, quality-checks and schedules social posts — but you approve every single one. No SaaS. No telemetry. Your keys, your data, your server.",
  keywords: ["open source", "self-hosted", "AI social media", "automation", "Docker", "Buffer", "X", "Threads", "NVIDIA NIM"],
  authors: [{ name: "Masthead Contributors" }],
  openGraph: {
    title: "Masthead — Own your AI social publishing",
    description:
      "The open-source AI editorial desk: research, draft, critique, approve, schedule, publish. Self-hosted, human-controlled, telemetry-free.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Masthead — Own your AI social publishing",
    description: "Self-hosted AI editorial desk. You approve every post. Clone → configure → docker compose up.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
