"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  FileCode,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { CitationCodeDrawer } from "@/components/chat/citation-code-drawer";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { api, type Citation, type LearningPathStep, type Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

export function SenseiLearningPath({ repo }: { repo: Repository }) {
  const router = useRouter();
  const pathStorageKey = `sensai_learning_path_${repo.id}`;
  const doneStorageKey = `sensai_learning_done_${repo.id}`;

  const [steps, setSteps] = useState<LearningPathStep[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(pathStorageKey);
      return raw ? (JSON.parse(raw) as LearningPathStep[]) : [];
    } catch {
      return [];
    }
  });

  const [completed, setCompleted] = useState<number[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(doneStorageKey);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(doneStorageKey, JSON.stringify(completed));
    } catch {}
  }, [completed, doneStorageKey]);

  const generateMutation = useMutation({
    mutationFn: () => api.generateLearningPath(repo.id),
    onSuccess: (data) => {
      setSteps(data);
      setCompleted([]);
      try {
        localStorage.setItem(pathStorageKey, JSON.stringify(data));
      } catch {}
    },
  });

  const toggleCompleted = (stepNumber: number) => {
    setCompleted((prev) =>
      prev.includes(stepNumber)
        ? prev.filter((n) => n !== stepNumber)
        : [...prev, stepNumber]
    );
  };

  const progressPct =
    steps.length > 0 ? Math.round((completed.length / steps.length) * 100) : 0;

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
            <BookOpen className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-foreground">
                SENSAI Mode — Guided Learning Path
              </h2>
              <span className="rounded border border-amber-500/30 bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
                5-STEP SYLLABUS
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Master {repo.name} step by step — from entry point and auth to core services and UI.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {steps.length > 0 && (
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                {completed.length}/{steps.length}
              </span>
              <span>mastered ({progressPct}%)</span>
            </div>
          )}

          <Button
            type="button"
            size="sm"
            disabled={generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
            className="h-8 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium"
          >
            {generateMutation.isPending ? (
              <>
                <Spinner className="size-3.5" />
                <span>Generating…</span>
              </>
            ) : steps.length > 0 ? (
              <>
                <RefreshCw className="size-3.5" />
                <span>Regenerate Path</span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" />
                <span>Generate Learning Path</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Body */}
      {generateMutation.isError && (
        <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          {(generateMutation.error as Error)?.message ?? "Could not generate learning path."}
        </div>
      )}

      {steps.length === 0 && !generateMutation.isPending ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/50 p-8 text-center">
          <p className="text-xs text-muted-foreground max-w-md">
            Click <strong className="text-foreground">Generate Learning Path</strong> to let SENSAI build a personalized 5-step reading order with clickable source files and guided questions.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {/* Progress Bar */}
          {steps.length > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-[#15803d] dark:bg-[#34d399] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {steps.map((step) => {
            const isDone = completed.includes(step.stepNumber);
            const padded = String(step.stepNumber).padStart(2, "0");

            return (
              <div
                key={step.stepNumber}
                className={cn(
                  "rounded-xl border p-4 transition-colors",
                  isDone
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-border bg-background/60 hover:border-amber-500/40"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleCompleted(step.stepNumber)}
                      title={isDone ? "Mark as incomplete" : "Mark step as mastered"}
                      className="mt-0.5 shrink-0 transition-transform active:scale-90 cursor-pointer"
                    >
                      {isDone ? (
                        <CheckCircle2 className="size-5 text-[#15803d] dark:text-[#34d399]" />
                      ) : (
                        <Circle className="size-5 text-muted-foreground/60 hover:text-[#15803d] dark:hover:text-[#34d399]" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-amber-500/30 bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
                          STEP {padded}
                        </span>
                        <span className="rounded border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {step.focusArea}
                        </span>
                        <h3
                          className={cn(
                            "font-heading text-sm font-bold text-foreground",
                            isDone && "line-through opacity-75"
                          )}
                        >
                          {step.title}
                        </h3>
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {step.summary}
                      </p>

                      {step.keyFiles && step.keyFiles.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {step.keyFiles.map((filePath) => (
                            <button
                              key={filePath}
                              type="button"
                              onClick={() =>
                                setActiveCitation({
                                  filePath,
                                  startLine: null,
                                  endLine: null,
                                  language: repo.language,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-mono text-[11px] text-foreground hover:border-amber-500/60 hover:bg-[#fef3c7]/40 dark:hover:bg-[#292318]/60 transition-colors cursor-pointer"
                            >
                              <FileCode className="size-3 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="truncate max-w-60">{filePath}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      router.push(
                        `/chat/${repo.id}?newSession=true&prompt=${encodeURIComponent(step.explorePrompt)}`
                      )
                    }
                    className="h-8 shrink-0 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium"
                  >
                    <MessageSquare className="size-3.5" />
                    <span>Explain This Step</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CitationCodeDrawer
        repo={repo}
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </section>
  );
}
