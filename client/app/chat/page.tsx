"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FolderGit2, MessageSquare, RefreshCw } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { RequireAuth } from "@/components/providers/require-auth";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRepos } from "@/hooks/use-repos";

function ChatWorkspaceEntry() {
  const router = useRouter();
  const reposQuery = useRepos();

  useEffect(() => {
    if (reposQuery.isLoading || reposQuery.isError) return;
    const repos = reposQuery.data ?? [];
    if (repos.length === 0) return;

    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const requestedRepoId = params?.get("repo");

    const targetRepo =
      (requestedRepoId ? repos.find((r) => r.id === requestedRepoId) : undefined) ||
      repos.find((r) => r.indexStatus === "READY") ||
      repos.find((r) => r.indexStatus === "INDEXING") ||
      repos[0];

    const forwardParams = new URLSearchParams();
    const prompt = params?.get("prompt");
    const newSession = params?.get("newSession");
    if (prompt) forwardParams.set("prompt", prompt);
    if (newSession) forwardParams.set("newSession", newSession);
    const qs = forwardParams.toString();

    router.replace(`/chat/${targetRepo.id}${qs ? `?${qs}` : ""}`);
  }, [reposQuery.data, reposQuery.isLoading, reposQuery.isError, router]);

  if (reposQuery.isLoading || (reposQuery.data && reposQuery.data.length > 0)) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <Spinner className="size-4" />
          <span>Opening SENSAI chat workspace…</span>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl border border-border bg-card">
          <MessageSquare className="size-5 text-amber-600 dark:text-amber-400" />
        </div>
        <h2 className="mt-4 font-heading text-lg font-bold text-foreground">
          {reposQuery.isError
            ? "Could not load your repositories"
            : "No repositories found yet"}
        </h2>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {reposQuery.isError
            ? "Check that the backend is running and your GitHub session is active, then try again."
            : "Sync your GitHub repositories first, then pick one to index and chat with SENSAI."}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Button
            onClick={() => reposQuery.refetch()}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="size-3.5" />
            <span>Retry Sync</span>
          </Button>
          <Button variant="outline" render={<Link href="/dashboard/repo" />}>
            <FolderGit2 className="mr-2 size-3.5" />
            <span>View Repositories</span>
          </Button>
        </div>
      </div>
    </AppShell>
  );
}

export default function ChatIndexPage() {
  return (
    <RequireAuth>
      <ChatWorkspaceEntry />
    </RequireAuth>
  );
}
