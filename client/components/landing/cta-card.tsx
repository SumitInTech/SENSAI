"use client";

import React from "react";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { GitHubIcon } from "@/components/icons/github-icon";
import { getGithubLoginUrl } from "@/lib/api";

export function CallToActionCard() {
  return (
    <section className="relative mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      {/* Main Blueprint CTA Card */}
      <div className="group relative overflow-hidden rounded-3xl border border-border bg-card p-8 sm:p-12 md:p-16 text-center transition-colors duration-200 hover:border-primary/40">
        {/* Subtle internal blueprint grid */}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_50%,#000_60%,transparent_100%)] opacity-35" />

        {/* Blueprint Corner Crosshairs */}
        <span className="pointer-events-none absolute top-3 left-3 font-mono text-[11px] text-muted-foreground/50 select-none">+</span>
        <span className="pointer-events-none absolute top-3 right-3 font-mono text-[11px] text-muted-foreground/50 select-none">+</span>
        <span className="pointer-events-none absolute bottom-3 left-3 font-mono text-[11px] text-muted-foreground/50 select-none">+</span>
        <span className="pointer-events-none absolute bottom-3 right-3 font-mono text-[11px] text-muted-foreground/50 select-none">+</span>

        {/* Top Badge */}
        <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-4 py-1 text-[11px] font-semibold text-primary">
          <Sparkles className="size-3 text-primary" />
          <span>Instant Codebase Comprehension</span>
        </div>

        {/* Heading */}
        <h2 className="mt-4 font-heading text-2xl sm:text-3xl md:text-[40px] font-extrabold tracking-tight text-foreground leading-[1.15]">
          Ready to converse with your codebase?
        </h2>

        {/* Subtitle */}
        <p className="mx-auto mt-3 max-w-xl text-xs sm:text-sm md:text-[15px] leading-relaxed text-muted-foreground">
          Connect your GitHub repository in seconds. Ask architecture questions, trace token execution paths, and receive verified answers with clickable line-level citations.
        </p>

        {/* Action Row */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5 max-w-lg mx-auto">
          {/* Primary GitHub Connect */}
          <a
            href={getGithubLoginUrl()}
            className="group/btn relative inline-flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl bg-slate-950 px-6 py-3 text-xs sm:text-sm font-semibold text-white shadow-md hover:bg-slate-800 hover:shadow-[0_0_24px_rgba(59,130,246,0.35)] hover:scale-[1.02] active:scale-95 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 transition-all duration-300 cursor-pointer"
          >
            <GitHubIcon className="size-4 transition-transform duration-300 group-hover/btn:scale-110" />
            <span>Connect with GitHub</span>
            <ArrowRight className="size-3.5 transition-transform duration-300 group-hover/btn:translate-x-1" />
          </a>
        </div>

        {/* Telemetry Micro Badges */}
        <div className="mt-8 pt-6 border-t border-slate-200/60 dark:border-slate-800/60 flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-[10.5px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            <span>40+ Languages Supported</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            <span>Salted AES-256 Vault</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            <span>3,072-Dim PGVector</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            <span>Exact Line Citations</span>
          </span>
        </div>
      </div>
    </section>
  );
}
