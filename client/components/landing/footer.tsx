"use client";

import React from "react";
import { GitHubIcon } from "@/components/icons/github-icon";
import { LinkedInIcon } from "@/components/icons/linkedin-icon";

export function LandingFooter() {
  return (
    <footer className="relative w-full border-t border-border bg-background text-muted-foreground transition-colors overflow-hidden">
      {/* Brand Statement + Social Links + Creator Badge */}
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-6 sm:px-6 lg:px-8 flex flex-col items-center justify-center text-center">
        {/* Tagline */}
        <p className="max-w-md text-xs sm:text-[13px] leading-relaxed text-muted-foreground">
          SENSAI is the codebase companion you&apos;ve been searching for.
        </p>

        {/* GitHub and LinkedIn Social Links */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <a
            href="https://github.com/SumitInTech"
            target="_blank"
            rel="noreferrer"
            aria-label="SumitInTech GitHub"
            className="group flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-muted transition-all duration-150 active:scale-95"
          >
            <GitHubIcon className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-150 group-hover:scale-110" />
            <span>GitHub (@SumitInTech)</span>
          </a>

          <a
            href="https://linkedin.com/in/sumit-kumar-86a635349"
            target="_blank"
            rel="noreferrer"
            aria-label="Sumit Kumar on LinkedIn"
            className="group flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-muted transition-all duration-150 active:scale-95"
          >
            <LinkedInIcon className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-150 group-hover:scale-110" />
            <span>LinkedIn (Sumit Kumar)</span>
          </a>
        </div>

        {/* Author Attribution */}
        <div className="mt-5 text-[11.5px] sm:text-xs text-muted-foreground flex items-center gap-1.5">
          <span>Sumit Kumar</span>
          <span>•</span>
          <a
            href="https://github.com/SumitInTech"
            target="_blank"
            rel="noreferrer"
            aria-label="Sumit Kumar GitHub"
            className="font-medium text-foreground hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
          >
            SumitInTech
          </a>
        </div>
      </div>

      {/* Massive Typographic Wordmark Base with Ambient Breathing Pulse */}
      <div className="relative w-full overflow-hidden select-none pointer-events-none pt-2">
        <div className="flex items-baseline justify-center w-full px-2">
          <span className="font-heading text-[15.5vw] font-black uppercase tracking-[-0.04em] text-border/90 dark:text-border/60 leading-[0.76] block text-center transition-all animate-wordmark-breath">
            SENSAI
          </span>
        </div>
      </div>
    </footer>
  );
}
