export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    me: () => [...queryKeys.auth.all, "me"] as const,
  },
  repos: {
    all: ["repos"] as const,
    list: () => [...queryKeys.repos.all, "list"] as const,
    detail: (id: string) => [...queryKeys.repos.all, "detail", id] as const,
    status: (id: string) => [...queryKeys.repos.all, "status", id] as const,
    readme: (id: string) => [...queryKeys.repos.all, "readme", id] as const,
    tree: (id: string) => [...queryKeys.repos.all, "tree", id] as const,
    file: (id: string, path: string) =>
      [...queryKeys.repos.all, "file", id, path] as const,
    commits: (id: string) => [...queryKeys.repos.all, "commits", id] as const,
    commitDetail: (id: string, sha: string) =>
      [...queryKeys.repos.all, "commit", id, sha] as const,
  },
  chat: {
    all: ["chat"] as const,
    sessions: (repositoryId: string) =>
      [...queryKeys.chat.all, "sessions", repositoryId] as const,
    messages: (sessionId: string) =>
      [...queryKeys.chat.all, "messages", sessionId] as const,
  },
};