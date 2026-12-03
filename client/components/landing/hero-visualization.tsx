"use client";

import React, { useState } from "react";
import { Folder, FileCode, CheckCircle2 } from "lucide-react";

export function HeroVisualization() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMousePos({ x, y });
  }

  function handleMouseLeave() {
    setMousePos({ x: 0, y: 0 });
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex min-h-[460px] w-full items-center justify-center overflow-visible select-none lg:min-h-[540px]"
    >
      {/* Layer 1: Soft Ambient Radial Glow */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="size-[340px] rounded-full bg-primary/10 blur-3xl" />
      </div>

      {/* Layer 2: Subtle Ambient Platform */}
      <div className="pointer-events-none absolute bottom-12 h-20 w-80 rounded-[100%] border border-primary/20" />

      {/* Connection SVG Lines */}
      <svg
        className="pointer-events-none absolute inset-0 size-full stroke-primary/30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M 140 180 Q 220 220 280 260"
          strokeDasharray="4 4"
          strokeWidth="1.5"
          className="opacity-40 dark:opacity-60"
        />
        <path
          d="M 380 180 Q 330 220 300 260"
          strokeDasharray="4 4"
          strokeWidth="1.5"
          className="opacity-40 dark:opacity-60"
        />
        <path
          d="M 170 340 Q 230 310 280 290"
          strokeDasharray="4 4"
          strokeWidth="1.5"
          className="opacity-40 dark:opacity-60"
        />
        <path
          d="M 370 340 Q 330 310 300 290"
          strokeDasharray="4 4"
          strokeWidth="1.5"
          className="opacity-40 dark:opacity-60"
        />
      </svg>

      {/* Layer 3: Central SENSAI "Core" */}
      <div
        style={{
          transform: `translate(${mousePos.x * 6}px, ${mousePos.y * 6}px)`,
          transition: "transform 0.2s ease-out",
        }}
        className="relative z-20 flex flex-col items-center"
      >
        <div className="relative group">
          {/* Core Container */}
          <div className="relative size-36 sm:size-40 rounded-3xl border border-border bg-card p-2.5 shadow-lg">
            {/* Top Ear/Antenna Nodes */}
            <div className="absolute -top-3 left-6 size-4 rounded-full border border-primary/40 bg-primary shadow-sm" />
            <div className="absolute -top-3 right-6 size-4 rounded-full border border-primary/40 bg-primary shadow-sm" />

            {/* Screen Visor */}
            <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border border-border bg-[#121110] p-3 shadow-inner">
              {/* Screen Top Status bar */}
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono text-[9px] font-medium tracking-wider text-[#f5f2eb]">
                    SENSAI-CORE
                  </span>
                </div>
                <span className="font-mono text-[9px] text-emerald-400">RAG::ACTIVE</span>
              </div>

              {/* Visor Facial Expression / Code Radar */}
              <div className="my-auto flex flex-col items-center justify-center gap-1.5 py-1">
                <div className="flex items-center gap-6">
                  <div className="relative flex h-5 w-4 items-center justify-center rounded-md bg-amber-400">
                    <div className="size-1 rounded-full bg-[#121110]" />
                  </div>
                  <div className="relative flex h-5 w-4 items-center justify-center rounded-md bg-amber-400">
                    <div className="size-1 rounded-full bg-[#121110]" />
                  </div>
                </div>
                {/* Code Terminal Prompt line */}
                <div className="mt-1 flex items-center gap-1 rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-[#f5f2eb] border border-white/10">
                  <span className="text-amber-400">&gt;</span>
                  <span>ready_to_teach</span>
                  <span className="size-1 bg-orange-400 animate-ping rounded-full" />
                </div>
              </div>

              {/* Screen Bottom Bar */}
              <div className="flex items-center justify-between pt-1 text-[8px] font-mono text-[#a19b92]">
                <span>INDEX: 100%</span>
                <span className="text-orange-400">PGVECTOR</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Layer 4: Upper-Left Floating Repository Card */}
      <div
        style={{
          transform: `translate(${mousePos.x * -12}px, ${mousePos.y * -12}px) rotate(-3deg)`,
          transition: "transform 0.2s ease-out",
        }}
        className="animate-float-slow absolute top-6 left-4 z-30 sm:left-10 md:left-12 lg:-left-2"
      >
        <div className="w-48 sm:w-52 rounded-xl border border-border bg-card/95 p-3.5 shadow-xl shadow-foreground/5 backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between border-b border-border/80 pb-2">
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
              <Folder className="size-3.5 text-primary" />
              <span>&lt;Repository&gt;</span>
            </div>
            <span className="size-2 rounded-full bg-emerald-500" />
          </div>
          <div className="space-y-1.5 font-mono text-[11px] text-muted-foreground">
            <div className="flex items-center gap-2 rounded px-1.5 py-0.5 hover:bg-muted text-foreground font-medium">
              <span className="text-primary">📁</span> src/
            </div>
            <div className="flex items-center gap-2 pl-4 text-xs">
              <span className="text-primary/70">📁</span> app/
            </div>
            <div className="flex items-center gap-2 pl-4 text-xs">
              <span className="text-primary/70">📁</span> components/
            </div>
            <div className="flex items-center gap-2 pl-4 text-xs">
              <span className="text-primary/70">📁</span> services/
            </div>
            <div className="flex items-center gap-2 pl-4 text-xs">
              <span className="text-primary/70">📁</span> lib/
            </div>
          </div>
        </div>
      </div>

      {/* Layer 5: Upper-Right Floating Code Panel (AuthService.java) */}
      <div
        style={{
          transform: `translate(${mousePos.x * 14}px, ${mousePos.y * 14}px) rotate(2deg)`,
          transition: "transform 0.2s ease-out",
        }}
        className="animate-float-reverse absolute top-4 right-2 z-30 sm:right-6 md:right-8 lg:-right-4"
      >
        <div className="w-56 sm:w-64 rounded-xl border border-border bg-[#161b22] p-3 text-slate-200 shadow-2xl backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between border-b border-[#30363d] pb-1.5">
            <div className="flex items-center gap-1.5 font-mono text-xs font-medium text-slate-300">
              <FileCode className="size-3.5 text-[#58a6ff]" />
              <span>AuthService.java</span>
            </div>
            <span className="rounded bg-[#238636]/20 px-1.5 py-0.2 text-[9px] font-mono text-[#3fb950]">
              Indexed
            </span>
          </div>
          <pre className="font-mono text-[11px] leading-relaxed overflow-hidden">
            <code>
              <span className="text-[#ff7b72]">@Service</span>
              <br />
              <span className="text-[#ff7b72]">public class</span>{" "}
              <span className="text-[#ffa657]">AuthService</span> &#123;
              <br />
              &nbsp;&nbsp;<span className="text-[#ff7b72]">private final</span>{" "}
              <span className="text-[#79c0ff]">JwtUtil</span> jwt;
              <br />
              &nbsp;&nbsp;<span className="text-[#ff7b72]">public</span>{" "}
              <span className="text-[#79c0ff]">User</span>{" "}
              <span className="text-[#d2a8ff]">authenticate</span>(...) &#123;
              <br />
              &nbsp;&nbsp;&nbsp;&nbsp;
              <span className="text-[#8b949e]">{"// validates credentials"}</span>
              <br />
              &nbsp;&nbsp;&nbsp;&nbsp;
              <span className="text-[#8b949e]">{"// returns token"}</span>
              <br />
              &nbsp;&nbsp;&#125;
              <br />
              &#125;
            </code>
          </pre>
        </div>
      </div>

      {/* Layer 6: Lower-Left Floating Code Panel */}
      <div
        style={{
          transform: `translate(${mousePos.x * -16}px, ${mousePos.y * -16}px) rotate(1deg)`,
          transition: "transform 0.2s ease-out",
        }}
        className="animate-float-reverse absolute bottom-6 left-2 z-30 sm:left-6 md:left-8 lg:-left-4"
      >
        <div className="hidden sm:block w-52 sm:w-56 rounded-xl border border-border bg-[#0d1117] p-3 text-slate-200 shadow-xl backdrop-blur-md">
          <div className="mb-2 flex items-center gap-1.5 border-b border-[#30363d] pb-1.5 font-mono text-[11px] text-slate-400">
            <span className="size-2 rounded-full bg-cyan-400" />
            <span>vector_search.ts</span>
          </div>
          <pre className="font-mono text-[10px] leading-relaxed text-slate-300">
            <code>
              <span className="text-[#ff7b72]">const</span> match ={" "}
              <span className="text-[#79c0ff]">await</span> store.
              <span className="text-[#d2a8ff]">similaritySearch</span>(&#123;
              <br />
              &nbsp;&nbsp;query: <span className="text-[#a5d6ff]">&quot;auth flow&quot;</span>,
              <br />
              &nbsp;&nbsp;topK: <span className="text-[#79c0ff]">4</span>
              <br />
              &#125;);
            </code>
          </pre>
        </div>
      </div>

      {/* Layer 7: Floating Pill Labels */}
      {/* "Explore" */}
      <div
        style={{
          transform: `translate(${mousePos.x * -10}px, ${mousePos.y * -10}px)`,
        }}
        className="animate-float-slow absolute top-28 left-36 z-40 hidden sm:flex items-center gap-1 rounded-full border border-primary/30 bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-primary shadow-md backdrop-blur-md dark:border-primary/40"
      >
        <span>Explore</span>
      </div>

      {/* "Understand" */}
      <div
        style={{
          transform: `translate(${mousePos.x * 12}px, ${mousePos.y * 12}px)`,
        }}
        className="absolute top-24 right-40 z-40 hidden sm:flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-sm"
      >
        <span>Understand</span>
      </div>

      {/* "Ask" */}
      <div
        style={{
          transform: `translate(${mousePos.x * -8}px, ${mousePos.y * -8}px)`,
        }}
        className="absolute bottom-14 left-44 z-40 flex items-center gap-1 rounded-full border border-primary/30 bg-card px-2.5 py-1 text-[11px] font-semibold text-primary shadow-sm"
      >
        <span>Ask</span>
      </div>

      {/* "Build Faster" */}
      <div
        style={{
          transform: `translate(${mousePos.x * 10}px, ${mousePos.y * 10}px)`,
        }}
        className="absolute bottom-12 right-24 z-40 flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold text-foreground shadow-sm"
      >
        <CheckCircle2 className="size-3 text-emerald-500" />
        <span>Build Faster</span>
      </div>

      {/* Decorative Nodes */}
      <div className="absolute top-1/3 left-10 size-2.5 rounded-full bg-primary/70 animate-ping" />
      <div className="absolute bottom-1/3 right-12 size-2 rounded-full bg-amber-500/80" />
    </div>
  );
}
