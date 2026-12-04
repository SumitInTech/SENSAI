"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { ArchitectureView } from "@/components/architecture/architecture-view";
import { ExploreWorkspace } from "@/components/explorer/explore-workspace";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

function ExploreContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const repoId = searchParams.get("repo") ?? undefined;

  if (tab === "architecture") {
    return (
      <div className="flex flex-1 min-h-0 flex-col">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-card px-4">
          <Link
            href={repoId ? `/dashboard/explore?repo=${repoId}` : "/dashboard/explore"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to File Explorer</span>
          </Link>
        </div>
        <div className="flex-1 min-h-0">
          <ArchitectureView repoId={repoId} />
        </div>
      </div>
    );
  }

  return <ExploreWorkspace />;
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-8 bg-background">
          <div className="space-y-3 text-center">
            <Skeleton className="size-12 rounded-xl mx-auto bg-muted" />
            <Skeleton className="h-4 w-48 mx-auto bg-muted" />
          </div>
        </div>
      }
    >
      <AppShell hideHeader>
        <ExploreContent />
      </AppShell>
    </Suspense>
  );
}
