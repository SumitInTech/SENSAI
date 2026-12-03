"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FileCode, X } from "lucide-react";

import { citationHref } from "@/components/chat/citation-chips";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRepoFile } from "@/hooks/use-repos";
import type { Citation, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

export function CitationCodeDrawer({
  repo,
  citation,
  onClose,
}: {
  repo: Repository;
  citation: Citation | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const firstHighlightedRef = useRef<HTMLDivElement | null>(null);

  const fileQuery = useRepoFile(
    repo.id,
    citation?.filePath ?? null,
    Boolean(citation)
  );

  // Close on Escape
  useEffect(() => {
    if (!citation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [citation, onClose]);

  // Auto-scroll to highlighted line once content loads
  useEffect(() => {
    if (!fileQuery.data?.content || !citation?.startLine) return;
    const timer = setTimeout(() => {
      firstHighlightedRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [fileQuery.data?.content, citation?.startLine]);

  if (!citation) return null;

  const content = fileQuery.data?.content ?? "";
  const lines = content ? content.split("\n") : [];
  const start = citation.startLine ?? null;
  const end = citation.endLine ?? citation.startLine ?? null;

  const handleCopy = () => {
    if (!content) return;
    void navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]">
      {/* Backdrop click closes */}
      <div className="flex-1" onClick={onClose} />

      {/* Slide-over panel */}
      <aside className="flex h-full w-full sm:w-[540px] lg:w-[660px] flex-col border-l border-border bg-card text-card-foreground shadow-xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-background/70 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400">
              <FileCode className="size-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-xs font-semibold text-foreground">
                  {citation.filePath}
                </span>
                {start != null && (
                  <span className="shrink-0 rounded border border-amber-500/30 bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
                    L{start}{end && end !== start ? `–${end}` : ""}
                  </span>
                )}
              </div>
              <p className="truncate text-[10px] text-muted-foreground">
                {repo.fullName} · {repo.defaultBranch}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              disabled={!content}
              className="h-7 px-2.5 text-[11px] gap-1"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy</span>
                </>
              )}
            </Button>

            <a
              href={citationHref(repo, citation)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-medium text-foreground hover:bg-muted transition-colors"
            >
              <span>GitHub</span>
              <ExternalLink className="size-3 opacity-70" />
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close code drawer"
              className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Code Body */}
        <div className="flex-1 overflow-auto bg-background/40 font-mono text-xs leading-relaxed">
          {fileQuery.isLoading ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
              <Spinner className="size-4" />
              <span>Loading {citation.filePath.split("/").pop()}…</span>
            </div>
          ) : fileQuery.isError ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-medium text-destructive">
                Could not fetch file content from GitHub.
              </p>
              <a
                href={citationHref(repo, citation)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <span>Open on GitHub</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
          ) : (
            <div className="py-2">
              {lines.map((line, index) => {
                const lineNum = index + 1;
                const isHighlighted =
                  start != null && end != null && lineNum >= start && lineNum <= end;
                const isFirstHighlight = start != null && lineNum === start;

                return (
                  <div
                    key={lineNum}
                    ref={isFirstHighlight ? firstHighlightedRef : undefined}
                    className={cn(
                      "flex items-start px-3 py-0.5 transition-colors",
                      isHighlighted
                        ? "bg-[#fef3c7]/85 dark:bg-[#292318] border-l-2 border-[#d97706]"
                        : "border-l-2 border-transparent hover:bg-muted/40"
                    )}
                  >
                    <span
                      className={cn(
                        "w-11 shrink-0 select-none pr-3 text-right text-[11px] tabular-nums",
                        isHighlighted
                          ? "font-semibold text-[#b45309] dark:text-[#fbbf24]"
                          : "text-muted-foreground/50"
                      )}
                    >
                      {lineNum}
                    </span>
                    <pre className="flex-1 whitespace-pre-wrap break-all text-[11.5px] text-foreground">
                      {line || " "}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
