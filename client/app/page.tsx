"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Code2,
  Folder,
  LayoutDashboard,
  LogOut,
  MessageSquareCode,
  Settings,
  Sparkles,
} from "lucide-react";

import { SensaiIcon, SensaiWordmark } from "@/components/icons/sensai-icon";
import { GitHubIcon } from "@/components/icons/github-icon";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCurrentUser, useLogout } from "@/hooks/use-auth";
import { AppMockupPreview } from "@/components/landing/app-mockup-preview";
import { FeaturesSection } from "@/components/landing/features-section";
import { CallToActionCard } from "@/components/landing/cta-card";
import { LandingFooter } from "@/components/landing/footer";
import { InteractiveGridBackground } from "@/components/landing/interactive-grid-background";
import GhostFibers from "@/components/ui/GhostFibers";
import { getGithubLoginUrl } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const logout = useLogout();

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Hero Section Background */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[680px] w-full overflow-hidden z-0">
        <GhostFibers
          glowColor="#d97706"
          layers={3}
          twist={1.2}
          threads={72}
          fiberStyle="dots"
          depthOfField={0.85}
          hoverEffect="focus"
          intro
          mouseInteraction
          lineColor="#e5e0d8"
          secondaryColor="#ea580c"
          gradient="depth"
          waves={1}
          volume={0.7}
          spread={1}
          scale={1}
          rotation={18}
          perspective={0.65}
          density={1}
          thickness={1}
          tips={0}
          foldGlow={1}
          speed={0.5}
          flow={0.4}
          rollSpeed={0.15}
          focusDepth={0}
          particles={0.5}
          sparkle={0.5}
          glow={0.8}
          brightness={1}
          vignette={0.3}
          grain={0.06}
          mouseStrength={1}
          pulseOnClick
          lightMode={false}
        />
        {/* Soft bottom fade into page background */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-background to-transparent" />
      </div>

      {/* Navigation Bar */}
      <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Left: Brand */}
          <Link href="/" className="flex items-center gap-2.5">
            <SensaiIcon className="size-8" />
            <SensaiWordmark className="h-6" />
          </Link>


          {/* Right Controls */}
          <div className="flex items-center gap-3">
            <ModeToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger className="group flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 text-xs font-medium text-foreground transition-all hover:border-primary/40 hover:bg-muted outline-none cursor-pointer active:scale-95">
                  <Avatar className="size-6.5 rounded-full border border-border">
                    <AvatarImage
                      src={user.avatarUrl ?? undefined}
                      alt={user.githubUsername || user.displayName}
                    />
                    <AvatarFallback className="rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {(user.displayName || user.githubUsername || "U").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="font-semibold text-foreground max-w-[130px] truncate">
                    {user.githubUsername || user.displayName}
                  </span>
                  <ChevronDown className="size-3 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="min-w-52 rounded-xl p-1 shadow-lg border-border"
                  side="bottom"
                  align="end"
                  sideOffset={8}
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="px-2.5 py-1.5 font-normal">
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {user.displayName || user.githubUsername}
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate">
                          @{user.githubUsername}
                        </span>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => router.push("/dashboard")}
                    className="cursor-pointer gap-2"
                  >
                    <LayoutDashboard className="size-3.5 text-primary" />
                    <span>Go to Dashboard</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => router.push("/dashboard/settings")}
                    className="cursor-pointer gap-2"
                  >
                    <Settings className="size-3.5 text-muted-foreground" />
                    <span>Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => logout.mutate()}
                    disabled={logout.isPending}
                    className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                  >
                    <LogOut className="size-3.5" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <a
                href={getGithubLoginUrl()}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary/90"
              >
                <GitHubIcon className="size-4" />
                <span>Sign in</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Main Hero Container */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 pt-12 pb-10 sm:px-6 lg:px-8">
        {/* Centered Hero Header */}
        <div className="flex flex-col items-center text-center">
          {/* Top Announcement Pill Badge */}
          <div className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-border bg-card px-3 py-1.5 sm:px-4 text-[11px] sm:text-xs font-medium text-foreground transition-colors duration-200 hover:border-amber-500/60 animate-fade-in-up max-w-full">
            <Sparkles className="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate sm:overflow-visible">Turn any GitHub Repository into a Conversation</span>
          </div>

          {/* Main Headline */}
          <h1 className="mt-7 font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight text-foreground leading-[1.12] animate-fade-in-up [animation-duration:800ms] [animation-delay:150ms]">
            Your codebase, <br />
            <span className="text-amber-600 dark:text-amber-400 inline-block">
              now speaks.
            </span>
          </h1>

          {/* Supporting Subtext */}
          <p className="mt-4 max-w-2xl text-sm sm:text-lg text-muted-foreground leading-relaxed animate-fade-in-up [animation-duration:800ms] [animation-delay:300ms]">
            SENSAI helps you understand, explore, and master any GitHub repository
            using AI. Ask questions, trace architecture, and get clear answers with references
            to the actual source files.
          </p>

          {/* Main CTA */}
          <div className="mt-8 flex flex-col items-center w-full sm:w-auto animate-fade-in-up [animation-duration:800ms] [animation-delay:450ms]">
            {user ? (
              <Link
                href="/dashboard"
                className="group/btn relative inline-flex items-center justify-center gap-2.5 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary/90 active:scale-95 cursor-pointer w-full sm:w-auto"
              >
                <LayoutDashboard className="size-4 transition-transform duration-200 group-hover/btn:rotate-12" />
                <span>Go to Dashboard</span>
                <ArrowRight className="size-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
              </Link>
            ) : (
              <a
                href={getGithubLoginUrl()}
                className="group/btn relative inline-flex items-center justify-center gap-2.5 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary/90 active:scale-95 cursor-pointer w-full sm:w-auto"
              >
                <GitHubIcon className="size-4 transition-transform duration-300 group-hover/btn:scale-110" />
                <span>Continue with GitHub</span>
                <ArrowRight className="size-4 transition-transform duration-300 group-hover/btn:translate-x-1" />
              </a>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {user ? "Welcome back" : "Try it now • it's free"}
            </p>
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="mx-auto mt-8 max-w-3xl px-2 animate-fade-in-up [animation-duration:800ms] [animation-delay:600ms]">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Feature 1 */}
            <div className="group relative flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 transition-colors duration-150 hover:border-primary/50 cursor-default">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-primary">
                <MessageSquareCode className="size-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] font-semibold text-foreground transition-colors group-hover:text-primary">
                  Ask anything
                </h3>
                <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                  Answers on architecture, code, and logic.
                </p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="group relative flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 transition-colors duration-150 hover:border-amber-500/50 cursor-default">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Code2 className="size-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] font-semibold text-foreground transition-colors group-hover:text-amber-600 dark:group-hover:text-amber-400">
                  Source references
                </h3>
                <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                  See exact files and line numbers used.
                </p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="group relative flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 transition-colors duration-150 hover:border-emerald-500/50 cursor-default">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Folder className="size-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] font-semibold text-foreground transition-colors group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                  Explore faster
                </h3>
                <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                  Navigate files, functions, and systems.
                </p>
              </div>
            </div>

            {/* Feature 4 */}
            <div className="group relative flex items-start gap-2.5 rounded-xl border border-border bg-card p-2.5 transition-colors duration-150 hover:border-primary/50 cursor-default">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-primary">
                <Sparkles className="size-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[11px] font-semibold text-foreground transition-colors group-hover:text-primary">
                  For developers
                </h3>
                <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
                  Built for real codebases, not just docs.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Post-Hero Interactive Blueprint Grid Section (Spans all middle content until Footer) */}
      <main className="relative w-full isolate z-0">
        {/* Interactive Blueprint Grid with Cursor Glow & Subtle Magnification */}
        <InteractiveGridBackground
          opacity={0.2}
          hoverOpacity={0.1}
          hoverRadius={190}
          hoverScale={1.05}
          hoverColorLight="#d97706"
          hoverColorDark="#fbbf24"
          gridSize={40}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          {/* Product Preview Mockup */}
          <section className="mt-4">
            <AppMockupPreview />
          </section>

          {/* Feature Section */}
          <FeaturesSection />

          {/* Call To Action Card */}
          <CallToActionCard />
        </div>
      </main>

      {/* Landing Footer */}
      <LandingFooter />
    </div>
  );
}