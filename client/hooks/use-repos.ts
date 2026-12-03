"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type Repository } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { toast } from "@/components/ui/toast";



const INDEXING_POLL_MS = 2000;

function hasIndexingRepos(repos: Repository[] | undefined) {
  return repos?.some((repo) => repo.indexStatus === "INDEXING") ?? false;
}

function updateRepoInListCache(
  queryClient: ReturnType<typeof useQueryClient>,
  repo: Repository
) {
  queryClient.setQueryData<Repository[]>(queryKeys.repos.list(), (current) => {
    if (!current) return current;
    return current.map((item) => (item.id === repo.id ? repo : item));
  });
}

export function useRepos() {
  return useQuery({
    queryKey: queryKeys.repos.list(),
    queryFn: async () => {
      const repos = await api.listRepos(false);
      if (repos.length === 0) {
        return api.listRepos(true);
      }
      return repos;
    },
    staleTime: 30_000,
    refetchInterval: (query) =>
      hasIndexingRepos(query.state.data) ? INDEXING_POLL_MS : false,
  });
}

export function useRepository(repoId: string) {
  return useQuery({
    queryKey: queryKeys.repos.detail(repoId),
    queryFn: () => api.getRepo(repoId),
    enabled: Boolean(repoId),
    refetchInterval: (query) =>
      query.state.data?.indexStatus === "INDEXING" ? INDEXING_POLL_MS : false,
  });
}

export function useIndexStatus(repoId: string, enabled = false) {
  return useQuery({
    queryKey: queryKeys.repos.status(repoId),
    queryFn: () => api.indexStatus(repoId),
    enabled: Boolean(repoId) && enabled,
    refetchInterval: (query) =>
      query.state.data?.indexStatus === "INDEXING" ? 1500 : false,
  });
}

export function useRepoReadme(repoId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.repos.readme(repoId),
    queryFn: () => api.getReadme(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
  });
}

export function useRepoTree(repoId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.repos.tree(repoId),
    queryFn: () => api.getTree(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}

export function useRepoFile(repoId: string, path: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.repos.file(repoId, path ?? ""),
    queryFn: () => api.getFile(repoId, path!),
    enabled: Boolean(repoId) && Boolean(path) && enabled,
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
  });
}

export function useRepoCommits(repoId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.repos.commits(repoId),
    queryFn: () => api.getCommits(repoId),
    enabled: Boolean(repoId) && enabled,
    staleTime: 1000 * 60 * 3,
    refetchOnWindowFocus: false,
  });
}

export function useRepoCommitDetail(
  repoId: string,
  sha: string | null,
  enabled = true
) {
  return useQuery({
    queryKey: queryKeys.repos.commitDetail(repoId, sha ?? ""),
    queryFn: () => api.getCommitDetail(repoId, sha!),
    enabled: Boolean(repoId) && Boolean(sha) && enabled,
    staleTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
  });
}

export function useStartIndexing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (repoId: string) => api.startIndex(repoId),
    onSuccess: (repo) => {
      queryClient.setQueryData(queryKeys.repos.detail(repo.id), repo);
      updateRepoInListCache(queryClient, repo);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.status(repo.id),
      });
      toast.add({
        title: "Indexing started",
        description: `Indexing ${repo.fullName}…`,
        type: "loading",
      });
    },
    onError: (error: Error) => {
      toast.add({
        title: "Could not start indexing",
        description: error.message,
        type: "error",
      });
    },
  });
}

export function useUnindexRepo() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (repoId: string) => api.unindexRepo(repoId),
    onSuccess: (repo) => {
      queryClient.setQueryData(queryKeys.repos.detail(repo.id), repo);
      updateRepoInListCache(queryClient, repo);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.list(),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.detail(repo.id),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.status(repo.id),
      });
      toast.add({
        title: "Repository unindexed",
        description: `Removed indexing for ${repo.fullName}.`,
        type: "success",
      });
    },
    onError: (error: Error) => {
      toast.add({
        title: "Could not unindex repository",
        description: error.message,
        type: "error",
      });
    },
  });
}

export function useStopIndexing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (repoId: string) => api.stopIndexing(repoId),
    onSuccess: (repo) => {
      queryClient.setQueryData(queryKeys.repos.detail(repo.id), repo);
      updateRepoInListCache(queryClient, repo);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.list(),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.detail(repo.id),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.repos.status(repo.id),
      });
      toast.add({
        title: "Indexing stopped",
        description: `Stopped ongoing indexing for ${repo.fullName}.`,
        type: "info",
      });
    },
    onError: (error: Error) => {
      toast.add({
        title: "Could not stop indexing",
        description: error.message,
        type: "error",
      });
    },
  });
}

export function useRefreshRepos() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      toast.promise(api.listRepos(true), {
        loading: {
          title: "Syncing repositories",
          description: "Fetching the latest repos from GitHub…",
          type: "loading",
        },
        success: (repos) => ({
          title: "Sync successful",
          description: `${repos.length} repositories loaded`,
          type: "success",
        }),
        error: (error: Error) => ({
          title: "Sync failed",
          description:
            error instanceof Error ? error.message : "Could not sync repositories",
          type: "error",
        }),
      }),
    onSuccess: (repos) => {
      queryClient.setQueryData(queryKeys.repos.list(), repos);
    },
  });
}

export function getRepoProgress(repo: Pick<
  Repository,
  "filesProcessed" | "filesTotal"
>) {
  if (!repo.filesTotal) return 0;
  return Math.min(100, Math.round((repo.filesProcessed / repo.filesTotal) * 100));
}