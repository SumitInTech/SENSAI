"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Eye,
  FileCode,
  MessageSquare,
  Search,
  Sparkles,
} from "lucide-react";

import { CitationCodeDrawer } from "@/components/chat/citation-code-drawer";
import { Button } from "@/components/ui/button";
import { CustomSelectDropdown } from "@/components/ui/custom-select-dropdown";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useRepos } from "@/hooks/use-repos";
import { api, type Citation, type CodeSearchResult, type Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

function highlightSnippet(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark
        key={i}
        className="rounded bg-[#ffedd5] px-1 py-0.5 font-semibold text-[#c2410c] dark:bg-orange-500/20 dark:text-orange-300"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export function SearchView({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const reposQuery = useRepos();
  const readyRepos = useMemo(
    () => (reposQuery.data ?? []).filter((r) => r.indexStatus === "READY"),
    [reposQuery.data]
  );

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [matchFilter, setMatchFilter] = useState<"All" | "HYBRID" | "KEYWORD" | "SEMANTIC">("All");
  const [language, setLanguage] = useState("All");
  const [selectedRepoId, setSelectedRepoId] = useState("All");

  const [previewTarget, setPreviewTarget] = useState<{
    repo: Repository;
    citation: Citation;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const searchQuery = useQuery({
    queryKey: ["code-search", debouncedQuery, selectedRepoId, language],
    queryFn: () => api.searchCode(debouncedQuery, selectedRepoId, language),
    enabled: debouncedQuery.length >= 2,
    staleTime: 30_000,
  });

  const filteredResults = useMemo(() => {
    const items = searchQuery.data ?? [];
    if (matchFilter === "All") return items;
    return items.filter((item) => item.matchType === matchFilter);
  }, [searchQuery.data, matchFilter]);

  const hasSearched = debouncedQuery.length >= 2;

  const openFilePreview = (result: CodeSearchResult) => {
    const repo =
      readyRepos.find((r) => r.id === result.repositoryId) ??
      ({
        id: result.repositoryId,
        fullName: result.repositoryFullName,
        name: result.repositoryFullName.split("/").pop() || result.repositoryFullName,
        owner: result.repositoryFullName.split("/")[0] || "",
        defaultBranch: "main",
      } as Repository);

    setPreviewTarget({
      repo,
      citation: {
        filePath: result.filePath,
        startLine: null,
        endLine: null,
        language: result.language,
      },
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-3.5 sm:p-6 md:p-8">
      {/* Top Header */}
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Hybrid Code Search
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
          Combines PGVector semantic similarity with exact keyword &amp; file-path matching across your indexed repositories.
        </p>
      </div>

      {/* Search Input and Filter Bar */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search functions, classes, file paths, or concepts (min 2 chars)..."
            className="h-10 border-border bg-background pl-9 text-xs sm:text-sm focus:ring-1 focus:ring-ring font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          {/* Match Type Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "All", label: "All Matches" },
                { value: "HYBRID", label: "Hybrid" },
                { value: "KEYWORD", label: "Keyword" },
                { value: "SEMANTIC", label: "Semantic" },
              ] as const
            ).map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setMatchFilter(t.value)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                  matchFilter === t.value
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Repo & Language Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            <CustomSelectDropdown
              value={selectedRepoId}
              onChange={setSelectedRepoId}
              prefix="Repo: "
              options={[
                { value: "All", label: "All Indexed" },
                ...readyRepos.map((r) => ({ value: r.id, label: r.name })),
              ]}
              className="h-7 border-border bg-background text-xs text-foreground"
            />
            <CustomSelectDropdown
              value={language}
              onChange={setLanguage}
              prefix="Language: "
              options={[
                { value: "All", label: "All" },
                { value: "Java", label: "Java" },
                { value: "TypeScript", label: "TypeScript" },
                { value: "JavaScript", label: "JavaScript" },
                { value: "Python", label: "Python" },
              ]}
              className="h-7 border-border bg-background text-xs text-foreground"
            />
          </div>
        </div>
      </div>

      {/* Results Area */}
      <div className="mt-6 flex-1">
        {!hasSearched ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 p-12 text-center my-6">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-muted border border-border">
              <Search className="size-6 text-amber-600 dark:text-amber-400" />
            </div>
            <h3 className="mt-4 font-heading text-sm font-semibold text-foreground">
              Search across your indexed repositories
            </h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-md">
              Try searching for a class name (e.g., <code className="font-mono text-orange-600 dark:text-orange-400">IndexingService</code>), an endpoint (<code className="font-mono text-orange-600 dark:text-orange-400">/api/chat</code>), or a concept (<code className="font-mono text-orange-600 dark:text-orange-400">OAuth token encryption</code>).
            </p>
          </div>
        ) : searchQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 gap-2.5 text-xs text-muted-foreground">
            <Spinner className="size-4" />
            <span>Searching PGVector &amp; keyword index for &quot;{debouncedQuery}&quot;…</span>
          </div>
        ) : searchQuery.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-xs text-destructive">
            Search failed: {(searchQuery.error as Error)?.message ?? "Please try again."}
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 p-12 text-center my-6">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-muted border border-border">
              <FileCode className="size-6 text-muted-foreground" />
            </div>
            <h3 className="mt-4 font-heading text-sm font-semibold text-foreground">
              No matching code chunks found
            </h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-md">
              Make sure at least one repository is indexed (<span className="font-semibold text-emerald-700 dark:text-emerald-400">READY</span>) or try a broader query in SENSAI Chat.
            </p>
            <Button
              className="mt-5 gap-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => router.push("/dashboard/chat")}
            >
              <MessageSquare className="size-3.5" />
              <span>Ask in SENSAI Chat</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Found <strong className="text-foreground tabular-nums">{filteredResults.length}</strong> matches for{" "}
                <span className="font-mono text-orange-600 dark:text-orange-400">&quot;{debouncedQuery}&quot;</span>
              </span>
            </div>

            {filteredResults.map((result, idx) => (
              <div
                key={`${result.repositoryId}-${result.filePath}-${idx}`}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-amber-500/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <FileCode className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="font-mono text-xs font-semibold text-foreground truncate">
                      {result.filePath}
                    </span>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {result.repositoryFullName}
                    </span>
                    {result.language && (
                      <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {result.language}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold border",
                        result.matchType === "HYBRID"
                          ? "border-amber-500/30 bg-[#fef3c7] text-[#b45309] dark:bg-[#292318] dark:text-[#fbbf24]"
                          : result.matchType === "KEYWORD"
                          ? "border-orange-500/30 bg-[#ffedd5] text-[#c2410c] dark:bg-orange-500/15 dark:text-orange-300"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      )}
                    >
                      <Sparkles className="size-2.5" />
                      {result.matchType}
                    </span>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openFilePreview(result)}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <Eye className="size-3" />
                      <span>View File</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => router.push(`/chat/${result.repositoryId}`)}
                      className="h-7 px-2.5 text-[11px] gap-1 bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      <MessageSquare className="size-3" />
                      <span>Chat</span>
                    </Button>
                  </div>
                </div>

                <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-background/60 p-3 font-mono text-[11.5px] leading-relaxed text-foreground whitespace-pre-wrap wrap-break-word">
                  {highlightSnippet(result.snippet, debouncedQuery)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>

      {previewTarget && (
        <CitationCodeDrawer
          repo={previewTarget.repo}
          citation={previewTarget.citation}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}
