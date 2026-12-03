"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode,
  GitCommitHorizontal,
  MessageSquare,
  Search,
} from "lucide-react";

import { CitationCodeDrawer } from "@/components/chat/citation-code-drawer";
import { Spinner } from "@/components/ui/spinner";
import { useRepoCommitDetail, useRepoCommits } from "@/hooks/use-repos";
import type { Citation, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

function renderPatchLines(patch: string) {
  return patch.split("\n").map((line, idx) => {
    const isAdd = line.startsWith("+") && !line.startsWith("+++");
    const isDel = line.startsWith("-") && !line.startsWith("---");
    const isHunk = line.startsWith("@@");

    return (
      <div
        key={idx}
        className={cn(
          "px-3 py-0.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap wrap-break-word",
          isAdd &&
            "bg-[#fef3c7]/55 text-[#92400e] dark:bg-amber-950/45 dark:text-amber-200",
          isDel &&
            "bg-[#ffedd5]/65 text-[#9a3412] dark:bg-orange-950/45 dark:text-orange-200",
          isHunk &&
            "bg-muted/80 text-amber-700 dark:text-amber-400 font-semibold border-y border-border/60"
        )}
      >
        {line || " "}
      </div>
    );
  });
}

export function RepoCommitsPanel({ repo }: { repo: Repository }) {
  const commitsQuery = useRepoCommits(repo.id);
  const [filterQuery, setFilterQuery] = useState("");
  const [selectedSha, setSelectedSha] = useState<string | null>(null);
  const [expandedFile, setExpandedFile] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  const commits = useMemo(() => commitsQuery.data ?? [], [commitsQuery.data]);

  const filteredCommits = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return commits;
    return commits.filter(
      (c) =>
        c.headline.toLowerCase().includes(q) ||
        c.shortSha.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q)
    );
  }, [commits, filterQuery]);

  const activeSha =
    selectedSha && commits.some((c) => c.sha === selectedSha)
      ? selectedSha
      : filteredCommits[0]?.sha ?? commits[0]?.sha ?? null;

  const detailQuery = useRepoCommitDetail(repo.id, activeSha, Boolean(activeSha));
  const detail = detailQuery.data;

  const explainPrompt = useMemo(() => {
    if (!detail) return "";
    const fileNames = detail.files
      .slice(0, 8)
      .map((f) => `${f.filename} (${f.status}, +${f.additions}/-${f.deletions})`)
      .join(", ");
    return `Explain commit ${detail.shortSha} ("${detail.headline}") in ${repo.fullName}. Files changed: ${fileNames}. Summarize what changed cleanly and check for any potential risks or edge cases.`;
  }, [detail, repo.fullName]);

  if (commitsQuery.isLoading) {
    return (
      <div className="mt-6 flex h-56 items-center justify-center gap-2.5 rounded-xl border border-border bg-card text-xs text-muted-foreground">
        <Spinner className="size-4" />
        <span>Loading recent commits from {repo.defaultBranch}…</span>
      </div>
    );
  }

  if (commitsQuery.isError) {
    return (
      <div className="mt-6 rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
        Could not load commit history for {repo.fullName}. Check repository access and try again.
      </div>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Recent Commits Timeline (5 cols) */}
      <div className="lg:col-span-5 rounded-xl border border-border bg-card p-4 shadow-xs flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <GitCommitHorizontal className="size-4 text-amber-600 dark:text-amber-400" />
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Recent Commits ({commits.length})
            </h2>
          </div>
          <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {repo.defaultBranch}
          </span>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter commits by message, SHA, author..."
            className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="mt-3 max-h-120 overflow-y-auto space-y-1.5 pr-1">
          {filteredCommits.length > 0 ? (
            filteredCommits.map((commit) => {
              const isSelected = commit.sha === activeSha;
              return (
                <button
                  key={commit.sha}
                  type="button"
                  onClick={() => {
                    setSelectedSha(commit.sha);
                    setExpandedFile(null);
                  }}
                  className={cn(
                    "w-full rounded-lg border p-3 text-left transition-colors cursor-pointer",
                    isSelected
                      ? "border-amber-600 bg-[#fef3c7]/45 dark:bg-[#292318]/75"
                      : "border-border bg-background/60 hover:border-amber-500/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-amber-500/35 bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
                      {commit.shortSha}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {commit.date
                        ? formatDistanceToNow(new Date(commit.date), { addSuffix: true })
                        : ""}
                    </span>
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-xs font-semibold text-foreground">
                    {commit.headline}
                  </div>
                  <div className="mt-1 font-mono text-[10.5px] text-muted-foreground truncate">
                    {commit.authorName}
                    {commit.authorLogin ? ` (@${commit.authorLogin})` : ""}
                  </div>
                </button>
              );
            })
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No matching commits found.
            </p>
          )}
        </div>
      </div>

      {/* Right: Commit Diff & AI Explain (7 cols) */}
      <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col">
        {detailQuery.isLoading ? (
          <div className="flex h-56 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-4" />
            <span>Loading commit diff…</span>
          </div>
        ) : detail ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-amber-500/35 bg-[#fef3c7] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]">
                    {detail.shortSha}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    +{detail.additions} / -{detail.deletions} across {detail.files.length} files
                  </span>
                </div>
                <h3 className="mt-2 font-heading text-sm font-bold text-foreground">
                  {detail.headline}
                </h3>
                {detail.message.includes("\n") && (
                  <p className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">
                    {detail.message.slice(detail.message.indexOf("\n")).trim()}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {detail.htmlUrl && (
                  <a
                    href={detail.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>GitHub</span>
                  </a>
                )}
                <Link
                  href={`/chat/${encodeURIComponent(repo.id)}?newSession=true&prompt=${encodeURIComponent(
                    explainPrompt
                  )}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <MessageSquare className="size-3.5" />
                  <span>Explain with SENSAI</span>
                </Link>
              </div>
            </div>

            {/* Changed Files & Expandable Unified Patches */}
            <div className="mt-4 space-y-2 max-h-120 overflow-y-auto pr-1">
              {detail.files.map((file) => {
                const isOpen = (expandedFile ?? detail.files[0]?.filename) === file.filename;
                return (
                  <div
                    key={file.filename}
                    className="rounded-lg border border-border bg-background/60 overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFile((curr) =>
                            curr === file.filename ? "" : file.filename
                          )
                        }
                        className="flex items-center gap-2 min-w-0 flex-1 text-left font-mono text-xs text-foreground cursor-pointer"
                      >
                        {isOpen ? (
                          <ChevronDown className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate font-semibold">{file.filename}</span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                          {file.status}
                        </span>
                        <span className="font-mono text-[10.5px] text-amber-700 dark:text-amber-300 tabular-nums">
                          +{file.additions}
                        </span>
                        <span className="font-mono text-[10.5px] text-orange-600 dark:text-orange-400 tabular-nums">
                          -{file.deletions}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCitation({
                              filePath: file.filename,
                              startLine: null,
                              endLine: null,
                              language: repo.language,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-foreground hover:border-amber-500/60 cursor-pointer"
                        >
                          <FileCode className="size-3 text-amber-600 dark:text-amber-400" />
                          <span>Open File</span>
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-border bg-card/80 overflow-x-auto">
                        {file.patch ? (
                          renderPatchLines(file.patch)
                        ) : (
                          <div className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                            Binary or large file diff not shown inline. Use &ldquo;Open File&rdquo; to inspect.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
            Select a commit on the left to inspect its diff and ask SENSAI to explain it.
          </div>
        )}
      </div>

      <CitationCodeDrawer
        repo={repo}
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
