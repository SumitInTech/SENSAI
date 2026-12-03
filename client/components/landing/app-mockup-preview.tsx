"use client";

import React from "react";
import {
  ChevronDown,
  Compass,
  Copy,
  FileCode,
  FileText,
  FolderGit2,
  MessageSquare,
  Search,
  Settings,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { SensaiIcon, SensaiWordmark } from "@/components/icons/sensai-icon";
import { GitHubIcon } from "@/components/icons/github-icon";

export function AppMockupPreview() {
  return (
    <div className="group relative mx-auto w-full max-w-6xl rounded-2xl border border-border bg-card shadow-sm overflow-hidden transition-colors duration-200 hover:border-primary/40">
      {/* Window Title Bar */}
      <div className="flex h-10 items-center border-b border-border bg-muted/50 px-4">
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-[#ff5f56] transition-transform duration-150 hover:scale-110 cursor-pointer" />
          <span className="size-3 rounded-full bg-[#ffbd2e] transition-transform duration-150 hover:scale-110 cursor-pointer" />
          <span className="size-3 rounded-full bg-[#27c93f] transition-transform duration-150 hover:scale-110 cursor-pointer" />
        </div>
      </div>

      {/* Window Body: 3-Column Split */}
      <div className="flex min-h-[500px]">
        {/* Left Column: Navigation Sidebar */}
        <div className="hidden md:flex w-52 shrink-0 flex-col justify-between border-r border-border bg-muted/40 p-3.5">
          <div>
            {/* Brand Logo in sidebar */}
            <div className="flex items-center gap-2 px-1 group/logo cursor-pointer">
              <SensaiIcon className="size-6" />
              <SensaiWordmark className="h-4.5" />
            </div>

            {/* Quick Search */}
            <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground transition-colors duration-150 hover:border-primary/50 cursor-pointer">
              <div className="flex items-center gap-2">
                <Search className="size-3.5 text-muted-foreground" />
                <span>Search...</span>
              </div>
              <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px] font-mono text-muted-foreground">
                ⌘K
              </kbd>
            </div>

            {/* Nav list */}
            <nav className="mt-4 space-y-1 text-xs">
              <div className="flex items-center gap-2.5 rounded-lg bg-primary/10 px-2.5 py-1.5 font-medium text-primary transition-all duration-150 hover:translate-x-0.5 cursor-pointer">
                <FolderGit2 className="size-4" />
                <span>Repositories</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-medium text-muted-foreground transition-all duration-200 hover:translate-x-1 hover:bg-muted/60 hover:text-foreground cursor-pointer">
                <MessageSquare className="size-4" />
                <span>Chat</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-medium text-muted-foreground transition-all duration-200 hover:translate-x-1 hover:bg-muted/60 hover:text-foreground cursor-pointer">
                <Compass className="size-4" />
                <span>Explore</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-medium text-muted-foreground transition-all duration-200 hover:translate-x-1 hover:bg-muted/60 hover:text-foreground cursor-pointer">
                <Search className="size-4" />
                <span>Search</span>
              </div>
            </nav>
          </div>

          {/* Bottom Settings */}
          <div className="border-t border-border pt-2">
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-all duration-200 hover:text-foreground cursor-pointer">
              <Settings className="size-4 transition-transform duration-300 hover:rotate-45" />
              <span>Settings</span>
            </div>
          </div>
        </div>

        {/* Center Column: Chat Stream Area */}
        <div className="flex flex-1 min-w-0 flex-col bg-card p-3.5 sm:p-5 text-xs">
          {/* Top Repo Header */}
          <div className="flex items-center gap-1.5 pb-4 border-b border-border">
            <GitHubIcon className="size-4 text-foreground transition-transform duration-200 hover:scale-110" />
            <span className="font-semibold text-foreground truncate">
              vercel/next.js
            </span>
            <ChevronDown className="size-3.5 text-muted-foreground cursor-pointer hover:text-foreground shrink-0" />
          </div>

          {/* Chat Transcript */}
          <div className="mt-4 flex flex-col space-y-4">
            {/* User Query Bubble */}
            <div className="ml-auto max-w-md rounded-2xl border border-border bg-muted px-4 py-2.5 font-medium text-foreground shadow-2xs transition-transform duration-200 hover:scale-[1.01]">
              How does the App Router handle authentication?
            </div>

            {/* Assistant Response */}
            <div className="flex items-start gap-3">
              <SensaiIcon className="size-7 shrink-0 rounded-lg mt-0.5 transition-transform duration-300 hover:scale-110 hover:rotate-6" />
              <div className="flex-1 min-w-0 space-y-3 text-muted-foreground leading-relaxed">
                <p>
                  The App Router in Next.js handles authentication through middleware
                  and server components. It uses a combination of route protection,
                  session management, and cookie-based auth.
                </p>
                <p className="font-medium text-foreground">
                  Key parts of the implementation:
                </p>

                {/* Citations Box */}
                <div className="rounded-xl border border-border bg-muted/50 p-3 my-2 text-xs space-y-1.5">
                  <div className="group/cite flex items-center gap-2 sm:gap-3 rounded-lg p-1.5 transition-colors duration-150 hover:bg-card hover:border hover:border-amber-500/40 cursor-pointer min-w-0">
                    <FileCode className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0 transition-colors" />
                    <span className="font-semibold text-foreground transition-colors group-hover/cite:text-amber-700 dark:group-hover/cite:text-amber-400 shrink-0">
                      middleware.ts
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      src/middleware.ts
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                      L12-34
                    </span>
                  </div>
                  <div className="group/cite flex items-center gap-2 sm:gap-3 rounded-lg p-1.5 transition-colors duration-150 hover:bg-card hover:border hover:border-amber-500/40 cursor-pointer min-w-0">
                    <FileCode className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0 transition-colors" />
                    <span className="font-semibold text-foreground transition-colors group-hover/cite:text-amber-700 dark:group-hover/cite:text-amber-400 shrink-0">
                      auth.ts
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      src/lib/auth.ts
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                      L1-52
                    </span>
                  </div>
                  <div className="group/cite flex items-center gap-2 sm:gap-3 rounded-lg p-1.5 transition-colors duration-150 hover:bg-card hover:border hover:border-amber-500/40 cursor-pointer min-w-0">
                    <FileCode className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0 transition-colors" />
                    <span className="font-semibold text-foreground transition-colors group-hover/cite:text-amber-700 dark:group-hover/cite:text-amber-400 shrink-0">
                      session.ts
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      src/lib/session.ts
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                      L8-29
                    </span>
                  </div>
                </div>

                <p>
                  The middleware runs before the request reaches your route, checks for a
                  valid session, and redirects unauthenticated users. Server components
                  can then access the session using cookies.
                </p>

                {/* Reaction Actions */}
                <div className="flex items-center gap-3 pt-1 text-muted-foreground">
                  <button type="button" className="p-1 rounded-md transition-colors duration-150 hover:text-foreground">
                    <Copy className="size-3.5" />
                  </button>
                  <button type="button" className="p-1 rounded-md transition-colors duration-150 hover:text-primary">
                    <ThumbsUp className="size-3.5" />
                  </button>
                  <button type="button" className="p-1 rounded-md transition-colors duration-150 hover:text-destructive">
                    <ThumbsDown className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Sources Side Drawer */}
        <div className="hidden lg:flex w-72 xl:w-80 shrink-0 flex-col gap-3 border-l border-border bg-muted/40 p-3.5 text-xs">
          <div className="flex items-center justify-between pb-1">
            <span className="font-semibold text-foreground">
              Sources
            </span>
            <X className="size-3.5 text-muted-foreground cursor-pointer hover:text-foreground" />
          </div>

          {/* Source Card 1 */}
          <div className="rounded-lg border border-border bg-card p-2.5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
              <div className="flex items-center gap-1.5">
                <FileText className="size-3.5 text-amber-600 dark:text-amber-400" />
                <span className="font-mono text-[11px] font-medium text-foreground">
                  src/middleware.ts
                </span>
              </div>
              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">L12 - 34</span>
            </div>
            <pre className="mt-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground overflow-hidden">
              <code>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">12</span><span className="text-amber-700 dark:text-amber-400 font-semibold">export function</span> middleware(request: ..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">13</span>  <span className="text-amber-700 dark:text-amber-400 font-semibold">const</span> token = request.cookies.get(&apos;..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">14</span>  <span className="text-amber-700 dark:text-amber-400 font-semibold">if</span> (!token) &#123;</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">15</span>    <span className="text-amber-700 dark:text-amber-400 font-semibold">return</span> NextResponse.redirect(&apos;/..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">16</span>  &#125;</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">17</span>..</div>
              </code>
            </pre>
          </div>

          {/* Source Card 2 */}
          <div className="rounded-lg border border-border bg-card p-2.5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
              <div className="flex items-center gap-1.5">
                <FileText className="size-3.5 text-amber-600 dark:text-amber-400" />
                <span className="font-mono text-[11px] font-medium text-foreground">
                  src/lib/auth.ts
                </span>
              </div>
              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">L1 - 52</span>
            </div>
            <pre className="mt-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground overflow-hidden">
              <code>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">1</span><span className="text-amber-700 dark:text-amber-400 font-semibold">import</span> &#123; cookies &#125; <span className="text-amber-700 dark:text-amber-400 font-semibold">from</span> &apos;next/head..&apos;</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">2</span><span className="text-amber-700 dark:text-amber-400 font-semibold">import</span> &#123; verify &#125; <span className="text-amber-700 dark:text-amber-400 font-semibold">from</span> &apos;@/lib/jwt&apos;</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">3</span></div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">4</span><span className="text-amber-700 dark:text-amber-400 font-semibold">export async function</span> getSession() &#123;</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">5</span>  <span className="text-amber-700 dark:text-amber-400 font-semibold">const</span> token = cookies().get(&apos;auth..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">6</span>..</div>
              </code>
            </pre>
          </div>

          {/* Source Card 3 */}
          <div className="rounded-lg border border-border bg-card p-2.5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
              <div className="flex items-center gap-1.5">
                <FileText className="size-3.5 text-amber-600 dark:text-amber-400" />
                <span className="font-mono text-[11px] font-medium text-foreground">
                  src/lib/session.ts
                </span>
              </div>
              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">L8 - 29</span>
            </div>
            <pre className="mt-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground overflow-hidden">
              <code>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">8</span><span className="text-amber-700 dark:text-amber-400 font-semibold">export async function</span> createSession(u..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">9</span>  <span className="text-amber-700 dark:text-amber-400 font-semibold">const</span> session = <span className="text-amber-700 dark:text-amber-400 font-semibold">await</span> db.session.cr..</div>
                <div><span className="inline-block w-4 text-muted-foreground/60 select-none">10</span> <span className="text-amber-700 dark:text-amber-400 font-semibold">return</span> session</div>
              </code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
