"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, type ChatMessage, type ChatSession } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { StreamChatError, streamChatMessage } from "@/lib/stream-chat";
import { extractTitleEssence, isDefaultTitle } from "@/lib/title-extractor";
import { toast } from "@/components/ui/toast";

export type FailedTurn = {
  prompt: string;
  code: string;
  status: number;
  retryable: boolean;
  retryAfterSeconds: number;
  message: string;
  occurredAt: string;
};

// Module-level single-flight lock per sessionId so rapid clicks never overlap
const inFlightSessions = new Map<string, AbortController>();

function generateRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useChatSessions(repositoryId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.chat.sessions(repositoryId),
    queryFn: () => api.listSessions(repositoryId),
    enabled: Boolean(repositoryId) && enabled,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
}

export function useChatMessages(
  sessionId: string | null,
  pollWhileGenerating = false
) {
  return useQuery({
    queryKey: queryKeys.chat.messages(sessionId ?? ""),
    queryFn: () => api.getMessages(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: pollWhileGenerating ? 1500 : false,
  });
}

export function useSessionGenerationStatus(
  sessionId: string | null,
  repositoryId: string,
  localStreaming: boolean
) {
  const queryClient = useQueryClient();
  const prevGeneratingRef = useRef(false);

  const statusQuery = useQuery({
    queryKey: ["chat", "session-status", sessionId ?? ""],
    queryFn: () => api.getSessionStatus(sessionId!),
    enabled: Boolean(sessionId) && !localStreaming,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.generating ? 1500 : false),
  });

  const serverGenerating = Boolean(statusQuery.data?.generating);

  useEffect(() => {
    if (prevGeneratingRef.current && !serverGenerating && sessionId) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chat.messages(sessionId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chat.sessions(repositoryId),
      });
    }
    prevGeneratingRef.current = serverGenerating;
  }, [serverGenerating, sessionId, repositoryId, queryClient]);

  return {
    ...statusQuery,
    serverGenerating,
  };
}

export function useCreateChatSession(repositoryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (title?: string) => api.createSession(repositoryId, title),
    onSuccess: (session) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chat.sessions(repositoryId),
      });
      if (!queryClient.getQueryData(queryKeys.chat.messages(session.id))) {
        queryClient.setQueryData(queryKeys.chat.messages(session.id), []);
      }
    },
    onError: (error: Error) => {
      toast.add({
        title: "Could not create chat",
        description: error.message,
        type: "error",
      });
    },
  });
}

export function useRenameChatSession(repositoryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ sessionId, title }: { sessionId: string; title: string }) =>
      api.renameSession(sessionId, title),
    onMutate: async ({ sessionId, title }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.chat.sessions(repositoryId),
      });
      const previous = queryClient.getQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId)
      );
      queryClient.setQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId),
        (old) =>
          (old ?? []).map((s) => (s.id === sessionId ? { ...s, title } : s))
      );
      return { previous };
    },
    onSuccess: (_, { sessionId, title }) => {
      queryClient.setQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId),
        (old) =>
          (old ?? []).map((s) => (s.id === sessionId ? { ...s, title } : s))
      );
      toast.add({
        title: "Session renamed",
        type: "success",
      });
    },
    onError: (error: Error, _, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.chat.sessions(repositoryId),
          context.previous
        );
      }
      toast.add({
        title: "Could not rename chat session",
        description: error.message,
        type: "error",
      });
    },
  });
}

export function useDeleteChatSession(repositoryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) => api.deleteSession(sessionId),
    onMutate: async (sessionId) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.chat.sessions(repositoryId),
      });
      const previous = queryClient.getQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId)
      );
      queryClient.setQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId),
        (old) => (old ?? []).filter((s) => s.id !== sessionId)
      );
      return { previous };
    },
    onSuccess: (_, sessionId) => {
      queryClient.setQueryData<ChatSession[]>(
        queryKeys.chat.sessions(repositoryId),
        (old) => (old ?? []).filter((s) => s.id !== sessionId)
      );
      toast.add({
        title: "Chat session deleted",
        type: "success",
      });
    },
    onError: (error: Error, _, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.chat.sessions(repositoryId),
          context.previous
        );
      }
      toast.add({
        title: "Could not delete chat session",
        description: error.message,
        type: "error",
      });
    },
  });
}

export type SendOptions = {
  targetSessionId?: string;
  retry?: boolean;
};

export function useStreamChat(sessionId: string | null, repositoryId?: string) {
  const queryClient = useQueryClient();
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [failedTurnBySession, setFailedTurnBySession] = useState<
    Record<string, FailedTurn | null>
  >({});

  const abortRef = useRef<AbortController | null>(null);
  const activeTargetIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // Close local SSE connection on route leave without calling server /stop so backend still
      // finishes persisting the reply into PostgreSQL for when the user returns.
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (activeTargetIdRef.current) {
        inFlightSessions.delete(activeTargetIdRef.current);
        activeTargetIdRef.current = null;
      }
    };
  }, []);

  const failedTurn = sessionId ? failedTurnBySession[sessionId] ?? null : null;

  const dismissFailedTurn = useCallback(() => {
    if (!sessionId) return;
    setFailedTurnBySession((prev) => ({ ...prev, [sessionId]: null }));
  }, [sessionId]);

  const send = useCallback(
    async (content: string, options: SendOptions = {}) => {
      const targetId = options.targetSessionId ?? sessionId;
      const trimmed = content.trim();
      if (!targetId || !trimmed) return;

      // Synchronous single-flight guard across clicks & remounts
      if (inFlightSessions.has(targetId)) {
        toast.add({
          title: "Response already generating",
          description:
            "Please wait for the current answer to finish before sending another prompt.",
          type: "info",
        });
        return;
      }

      const controller = new AbortController();
      inFlightSessions.set(targetId, controller);
      abortRef.current = controller;
      activeTargetIdRef.current = targetId;

      if (isMountedRef.current) {
        setStreamText("");
        setStatusNotice(null);
        setStreaming(true);
        setFailedTurnBySession((prev) => ({ ...prev, [targetId]: null }));
      }

      if (repositoryId) {
        const sessions = queryClient.getQueryData<ChatSession[]>(
          queryKeys.chat.sessions(repositoryId)
        );
        const curr = sessions?.find((s) => s.id === targetId);
        if (curr && isDefaultTitle(curr.title)) {
          const optimisticTitle = extractTitleEssence(trimmed);
          queryClient.setQueryData<ChatSession[]>(
            queryKeys.chat.sessions(repositoryId),
            (prev) =>
              (prev ?? []).map((s) =>
                s.id === targetId ? { ...s, title: optimisticTitle } : s
              )
          );
        }
      }

      const existingMessages =
        queryClient.getQueryData<ChatMessage[]>(queryKeys.chat.messages(targetId)) ?? [];
      const tailMsg = existingMessages[existingMessages.length - 1];
      const skipOptimisticUser =
        Boolean(options.retry) &&
        tailMsg?.role === "USER" &&
        tailMsg.content.trim() === trimmed;

      const optimisticId = `temp-${Date.now()}`;
      const optimistic: ChatMessage = {
        id: optimisticId,
        role: "USER",
        content: trimmed,
        citations: [],
        createdAt: new Date().toISOString(),
      };

      if (!skipOptimisticUser) {
        queryClient.setQueryData<ChatMessage[]>(
          queryKeys.chat.messages(targetId),
          (prev) => [...(prev ?? []), optimistic]
        );
      }

      const accumulatedTokens = { text: "" };
      const requestId = generateRequestId();

      try {
        await streamChatMessage(targetId, trimmed, {
          requestId,
          retry: Boolean(options.retry),
          signal: controller.signal,
          onSessionUpdated: (updated) => {
            if (repositoryId && updated?.title) {
              queryClient.setQueryData<ChatSession[]>(
                queryKeys.chat.sessions(repositoryId),
                (prev) =>
                  (prev ?? []).map((s) =>
                    s.id === updated.id ? { ...s, title: updated.title } : s
                  )
              );
            }
          },
          onStatus: (status) => {
            if (isMountedRef.current) {
              setStatusNotice(status.message);
            }
          },
          onUserMessage: (message) => {
            queryClient.setQueryData<ChatMessage[]>(
              queryKeys.chat.messages(targetId),
              (prev) => {
                const list = prev ?? [];
                const filtered = list.filter(
                  (m) => m.id !== optimisticId && m.id !== message.id
                );
                return [...filtered, message];
              }
            );
          },
          onToken: (token) => {
            accumulatedTokens.text += token;
            if (isMountedRef.current) {
              setStatusNotice(null);
              setStreamText(accumulatedTokens.text);
            }
          },
          onAssistantMessage: (message) => {
            accumulatedTokens.text = "";
            if (isMountedRef.current) {
              setStreamText("");
              setStatusNotice(null);
            }
            queryClient.setQueryData<ChatMessage[]>(
              queryKeys.chat.messages(targetId),
              (prev) => {
                const list = prev ?? [];
                const filtered = list.filter((m) => m.id !== message.id);
                return [...filtered, message];
              }
            );
            void queryClient.invalidateQueries({
              queryKey: queryKeys.chat.messages(targetId),
            });
            if (repositoryId) {
              void queryClient.invalidateQueries({
                queryKey: queryKeys.chat.sessions(repositoryId),
              });
            }
          },
          onDone: () => {
            if (isMountedRef.current) {
              setStatusNotice(null);
            }
            if (repositoryId) {
              void queryClient.invalidateQueries({
                queryKey: queryKeys.chat.sessions(repositoryId),
              });
            }
            if (accumulatedTokens.text.trim()) {
              const fallbackMsg: ChatMessage = {
                id: `assistant-${Date.now()}`,
                role: "ASSISTANT",
                content: accumulatedTokens.text,
                citations: [],
                createdAt: new Date().toISOString(),
              };
              queryClient.setQueryData<ChatMessage[]>(
                queryKeys.chat.messages(targetId),
                (prev) => [...(prev ?? []), fallbackMsg]
              );
              accumulatedTokens.text = "";
              if (isMountedRef.current) {
                setStreamText("");
              }
              void queryClient.invalidateQueries({
                queryKey: queryKeys.chat.messages(targetId),
              });
            }
          },
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          return;
        }
        if (repositoryId) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.chat.sessions(repositoryId),
          });
        }

        const streamErr = err instanceof StreamChatError ? err : null;
        const status = streamErr?.status ?? 500;
        const code = streamErr?.code ?? "STREAM_ERROR";
        const message =
          err instanceof Error ? err.message : "Unexpected AI model error";

        if (status === 409) {
          queryClient.setQueryData<ChatMessage[]>(
            queryKeys.chat.messages(targetId),
            (prev) => (prev ?? []).filter((m) => m.id !== optimisticId)
          );
          void queryClient.invalidateQueries({
            queryKey: ["chat", "session-status", targetId],
          });
          toast.add({
            title: "Chat session busy",
            description: message,
            type: "info",
          });
        } else {
          toast.add({
            title:
              status === 503
                ? "Model temporarily busy (503)"
                : status === 429
                ? "Rate limit reached (429)"
                : "Message failed",
            description: message,
            type: "error",
          });
        }

        if (accumulatedTokens.text.trim()) {
          queryClient.setQueryData<ChatMessage[]>(
            queryKeys.chat.messages(targetId),
            (prev) => [
              ...(prev ?? []),
              {
                id: `partial-${Date.now()}`,
                role: "ASSISTANT",
                content: accumulatedTokens.text,
                citations: [],
                createdAt: new Date().toISOString(),
              },
            ]
          );
        }

        accumulatedTokens.text = "";
        if (isMountedRef.current) {
          setStreamText("");
          setStatusNotice(null);
          setFailedTurnBySession((prev) => ({
            ...prev,
            [targetId]: {
              prompt: trimmed,
              code,
              status,
              retryable: streamErr?.retryable ?? true,
              retryAfterSeconds: streamErr?.retryAfterSeconds ?? 5,
              message,
              occurredAt: new Date().toISOString(),
            },
          }));
        }
      } finally {
        if (inFlightSessions.get(targetId) === controller) {
          inFlightSessions.delete(targetId);
        }
        if (abortRef.current === controller) {
          abortRef.current = null;
          activeTargetIdRef.current = null;
        }
        if (isMountedRef.current) {
          setStreaming(false);
          setStatusNotice(null);
        }
      }
    },
    [sessionId, repositoryId, queryClient]
  );

  const retryFailed = useCallback(() => {
    if (!sessionId) return;
    const failed = failedTurnBySession[sessionId];
    if (!failed) return;
    void send(failed.prompt, { targetSessionId: sessionId, retry: true });
  }, [sessionId, failedTurnBySession, send]);

  const stop = useCallback(async () => {
    const targetId = activeTargetIdRef.current ?? sessionId;
    abortRef.current?.abort();
    if (targetId) {
      inFlightSessions.delete(targetId);
      try {
        await api.stopSessionGeneration(targetId);
      } catch {
        // ignore stop race
      }
      void queryClient.invalidateQueries({
        queryKey: ["chat", "session-status", targetId],
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chat.messages(targetId),
      });
    }
    activeTargetIdRef.current = null;
    if (isMountedRef.current) {
      setStreaming(false);
      setStreamText("");
      setStatusNotice(null);
    }
  }, [sessionId, queryClient]);

  return {
    send,
    stop,
    streaming,
    streamText,
    statusNotice,
    failedTurn,
    retryFailed,
    dismissFailedTurn,
  };
}
