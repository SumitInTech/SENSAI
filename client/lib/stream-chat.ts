import { getApiBaseUrl, type ChatMessage } from "@/lib/api";

export type StructuredStreamErrorPayload = {
  code?: string;
  status?: number;
  retryable?: boolean;
  retryAfterSeconds?: number;
  message?: string;
};

export class StreamChatError extends Error {
  code: string;
  status: number;
  retryable: boolean;
  retryAfterSeconds: number;

  constructor(
    message: string,
    opts: {
      code?: string;
      status?: number;
      retryable?: boolean;
      retryAfterSeconds?: number;
    } = {}
  ) {
    super(message);
    this.name = "StreamChatError";
    this.code = opts.code ?? "STREAM_ERROR";
    this.status = opts.status ?? 500;
    this.retryable = opts.retryable ?? true;
    this.retryAfterSeconds = opts.retryAfterSeconds ?? 5;
  }
}

export type StreamChatHandlers = {
  requestId?: string;
  retry?: boolean;
  onSessionUpdated?: (session: { id: string; title: string }) => void;
  onUserMessage?: (message: ChatMessage) => void;
  onStatus?: (status: { message: string }) => void;
  onToken?: (token: string) => void;
  onAssistantMessage?: (message: ChatMessage) => void;
  onDone?: () => void;
  onError?: (error: Error) => void;
  signal?: AbortSignal;
};

export async function streamChatMessage(
  sessionId: string,
  content: string,
  handlers: StreamChatHandlers = {}
): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/chat/sessions/${sessionId}/messages`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content,
        ...(handlers.requestId ? { requestId: handlers.requestId } : {}),
        ...(handlers.retry ? { retry: true } : {}),
      }),
      signal: handlers.signal,
    }
  );

  if (!res.ok) {
    let message = res.statusText || "Request failed";
    try {
      const data = await res.json();
      message = data.message ?? data.error ?? message;
    } catch {
      // ignore non-JSON error body
    }
    throw new StreamChatError(message, {
      code:
        res.status === 409
          ? "SESSION_BUSY"
          : res.status === 503
          ? "MODEL_OVERLOADED"
          : res.status === 429
          ? "RATE_LIMITED"
          : "HTTP_ERROR",
      status: res.status,
      retryable: res.status === 409 || res.status === 429 || res.status >= 500,
      retryAfterSeconds: res.status === 429 ? 30 : 5,
    });
  }

  if (!res.body) {
    throw new StreamChatError("No response body for SSE stream", {
      code: "EMPTY_STREAM",
      status: 502,
      retryable: true,
    });
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedNormally = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      if (!part.trim()) continue;

      const lines = part.split("\n");
      let event = "message";
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith("event:")) {
          event = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }

      const data = dataLines.join("\n");
      if (!data) continue;

      try {
        if (event === "session_updated") {
          try {
            handlers.onSessionUpdated?.(JSON.parse(data) as { id: string; title: string });
          } catch {
            // ignore
          }
        } else if (event === "status") {
          try {
            const parsed = JSON.parse(data) as { message?: string };
            if (parsed.message) {
              handlers.onStatus?.({ message: parsed.message });
            }
          } catch {
            // ignore
          }
        } else if (event === "token") {
          handlers.onToken?.(JSON.parse(data) as string);
        } else if (event === "user_message") {
          handlers.onUserMessage?.(JSON.parse(data) as ChatMessage);
        } else if (event === "assistant_message") {
          handlers.onAssistantMessage?.(JSON.parse(data) as ChatMessage);
        } else if (event === "error") {
          let streamErr: StreamChatError;
          try {
            const parsed = JSON.parse(data) as StructuredStreamErrorPayload | string;
            if (typeof parsed === "string") {
              streamErr = new StreamChatError(parsed);
            } else {
              streamErr = new StreamChatError(
                parsed.message || "AI service encountered an error.",
                {
                  code: parsed.code,
                  status: parsed.status,
                  retryable: parsed.retryable,
                  retryAfterSeconds: parsed.retryAfterSeconds,
                }
              );
            }
          } catch {
            streamErr = new StreamChatError(data);
          }
          handlers.onError?.(streamErr);
          throw streamErr;
        } else if (event === "done") {
          completedNormally = true;
          handlers.onDone?.();
        }
      } catch (err) {
        if (event === "error") {
          throw err;
        }
        handlers.onError?.(
          err instanceof Error ? err : new Error("Failed to parse SSE event")
        );
      }
    }
  }

  if (!completedNormally) {
    handlers.onDone?.();
  }
}
