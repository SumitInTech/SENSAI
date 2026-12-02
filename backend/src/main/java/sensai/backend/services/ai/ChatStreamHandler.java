package sensai.backend.services.ai;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.fasterxml.jackson.databind.ObjectMapper;

import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.util.retry.Retry;
import sensai.backend.ai.chat.ChatModelRouter;
import sensai.backend.ai.chat.ChatModelRouter.ChatTarget;
import sensai.backend.dto.ChatMessageResponse;
import sensai.backend.dto.CitationDto;
import sensai.backend.entity.ChatMessage;
import sensai.backend.entity.MessageRole;
import sensai.backend.repository.ChatMessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Generation step: executes ordered primary/fallback chat targets with pre-token exponential
 * backoff retry, lightweight circuit breaking, decoupled browser SSE detach vs explicit stop,
 * and background database persistence so responses finish saving even if the user switches views.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ChatStreamHandler {

    private static final int MAX_PRE_TOKEN_RETRIES = 2;
    private static final Duration INITIAL_BACKOFF = Duration.ofMillis(900);
    private static final Duration MAX_BACKOFF = Duration.ofSeconds(3);
    private static final int CIRCUIT_FAILURE_THRESHOLD = 3;
    private static final long CIRCUIT_OPEN_DURATION_MS = 15_000L;

    private final ChatModelRouter chatModelRouter;
    private final ChatMessageRepository chatMessageRepository;
    private final CitationMapper citationMapper;
    private final ObjectMapper objectMapper;

    private final AtomicInteger consecutiveOverloadFailures = new AtomicInteger(0);
    private final AtomicLong circuitOpenUntilMs = new AtomicLong(0L);

    public record StructuredStreamError(
            String code,
            int status,
            boolean retryable,
            int retryAfterSeconds,
            String message) {
    }

    /**
     * Handle allowing an explicit user Stop action to abort the active model generation.
     */
    public static class StreamRunHandle {
        private final AtomicBoolean cancelledExplicitly = new AtomicBoolean(false);
        private final AtomicReference<Disposable> subscriptionRef = new AtomicReference<>();

        public void attachSubscription(Disposable disposable) {
            subscriptionRef.set(disposable);
            if (cancelledExplicitly.get() && disposable != null && !disposable.isDisposed()) {
                disposable.dispose();
            }
        }

        public void cancelExplicitly() {
            cancelledExplicitly.set(true);
            Disposable d = subscriptionRef.getAndSet(null);
            if (d != null && !d.isDisposed()) {
                d.dispose();
            }
        }

        public boolean isCancelledExplicitly() {
            return cancelledExplicitly.get();
        }
    }

    public SseEmitter stream(
            UUID sessionId,
            ChatMessageResponse savedUserMessage,
            List<CitationDto> citations,
            String systemPrompt,
            String userPrompt,
            String updatedTitle) {
        return stream(
                sessionId,
                savedUserMessage,
                citations,
                systemPrompt,
                userPrompt,
                updatedTitle,
                new StreamRunHandle(),
                () -> {});
    }

    public SseEmitter stream(
            UUID sessionId,
            ChatMessageResponse savedUserMessage,
            List<CitationDto> citations,
            String systemPrompt,
            String userPrompt,
            String updatedTitle,
            Runnable onFinallyRelease) {
        return stream(
                sessionId,
                savedUserMessage,
                citations,
                systemPrompt,
                userPrompt,
                updatedTitle,
                new StreamRunHandle(),
                onFinallyRelease);
    }

    public SseEmitter stream(
            UUID sessionId,
            ChatMessageResponse savedUserMessage,
            List<CitationDto> citations,
            String systemPrompt,
            String userPrompt,
            String updatedTitle,
            StreamRunHandle runHandle,
            Runnable onFinallyRelease) {

        SseEmitter emitter = new SseEmitter(RagSettings.STREAM_TIMEOUT_MS);
        StringBuilder fullReply = new StringBuilder();
        AtomicBoolean hasEmittedToken = new AtomicBoolean(false);
        AtomicBoolean sseWritable = new AtomicBoolean(true);

        // Passive SSE disconnect only stops writing bytes; the model call keeps running so
        // PostgreSQL still receives the finished answer if the user returns to chat later.
        emitter.onTimeout(() -> {
            sseWritable.set(false);
            try {
                emitter.complete();
            } catch (Exception ignored) {
            }
        });
        emitter.onError(err -> sseWritable.set(false));

        try {
            if (updatedTitle != null) {
                safeSendEvent(emitter, sseWritable, "session_updated",
                        Map.of("id", sessionId.toString(), "title", updatedTitle));
            }

            safeSendEvent(emitter, sseWritable, "user_message", savedUserMessage);

            // Fast-fail if upstream overload circuit breaker is currently open
            long remainingMs = circuitOpenUntilMs.get() - System.currentTimeMillis();
            if (remainingMs > 0) {
                int retryAfterSec = (int) Math.max(1, (remainingMs + 999) / 1000);
                StructuredStreamError breakerError = new StructuredStreamError(
                        "MODEL_OVERLOADED",
                        503,
                        true,
                        retryAfterSec,
                        "The AI provider is temporarily under heavy load. Please wait "
                                + retryAfterSec + " seconds and retry.");
                safeSendEvent(emitter, sseWritable, "error", breakerError);
                releaseSafely(onFinallyRelease);
                completeEmitterQuietly(emitter, sseWritable);
                return emitter;
            }

            List<ChatTarget> targets = chatModelRouter.getResilientTargets();
            Flux<String> tokenFlux = buildResilientTokenFlux(
                    targets,
                    0,
                    systemPrompt,
                    userPrompt,
                    hasEmittedToken,
                    emitter,
                    sseWritable)
                    .timeout(Duration.ofMillis(RagSettings.STREAM_TIMEOUT_MS));

            Disposable disposable = tokenFlux
                    .doOnNext(token -> {
                        if (runHandle.isCancelledExplicitly()) {
                            return;
                        }
                        if (token != null && !token.isEmpty()) {
                            hasEmittedToken.compareAndSet(false, true);
                            consecutiveOverloadFailures.set(0);
                            circuitOpenUntilMs.set(0L);
                            fullReply.append(token);
                            safeSendEvent(emitter, sseWritable, "token", token);
                        }
                    })
                    .doOnError(err -> {
                        if (runHandle.isCancelledExplicitly()) {
                            return;
                        }
                        log.error("Chat stream failed for session {} after retries/fallbacks", sessionId, err);
                        StructuredStreamError structured = classifyError(err);
                        if (structured.status() == 503 || structured.status() == 429) {
                            int failures = consecutiveOverloadFailures.incrementAndGet();
                            if (failures >= CIRCUIT_FAILURE_THRESHOLD) {
                                circuitOpenUntilMs.set(System.currentTimeMillis() + CIRCUIT_OPEN_DURATION_MS);
                            }
                        }
                        safeSendEvent(emitter, sseWritable, "error", structured);
                        completeEmitterQuietly(emitter, sseWritable);
                    })
                    .doOnComplete(() -> {
                        if (!runHandle.isCancelledExplicitly()) {
                            completeStream(emitter, sseWritable, sessionId, fullReply, citations);
                        } else {
                            completeEmitterQuietly(emitter, sseWritable);
                        }
                    })
                    .doFinally(signalType -> releaseSafely(onFinallyRelease))
                    .subscribe(
                            ignored -> {},
                            ignoredErr -> {}
                    );

            runHandle.attachSubscription(disposable);
        } catch (Exception ex) {
            log.error("Error initializing chat stream for session {}", sessionId, ex);
            StructuredStreamError structured = classifyError(ex);
            safeSendEvent(emitter, sseWritable, "error", structured);
            releaseSafely(onFinallyRelease);
            completeEmitterQuietly(emitter, sseWritable);
        }

        return emitter;
    }

    private Flux<String> buildResilientTokenFlux(
            List<ChatTarget> targets,
            int index,
            String systemPrompt,
            String userPrompt,
            AtomicBoolean hasEmittedToken,
            SseEmitter emitter,
            AtomicBoolean sseWritable) {

        ChatTarget current = targets.get(index);

        Flux<String> singleTarget = invokeTarget(current, systemPrompt, userPrompt)
                .retryWhen(Retry.backoff(MAX_PRE_TOKEN_RETRIES, INITIAL_BACKOFF)
                        .maxBackoff(MAX_BACKOFF)
                        .jitter(0.25)
                        .filter(err -> !hasEmittedToken.get() && isTransientOverloadError(err))
                        .doBeforeRetry(retrySignal -> {
                            log.warn("Transient AI error on {} ({}) attempt #{}; retrying before first token",
                                    current.providerName(),
                                    current.modelName(),
                                    retrySignal.totalRetries() + 1);
                            safeSendEvent(emitter, sseWritable, "status", Map.of(
                                    "message", "Model busy — retrying automatically (" + (retrySignal.totalRetries() + 1) + "/" + MAX_PRE_TOKEN_RETRIES + ")..."
                            ));
                        })
                        .onRetryExhaustedThrow((spec, signal) -> signal.failure()));

        if (index + 1 >= targets.size()) {
            return singleTarget;
        }

        ChatTarget next = targets.get(index + 1);
        return singleTarget.onErrorResume(
                err -> !hasEmittedToken.get() && isTransientOverloadError(err),
                err -> {
                    log.warn("Falling back from {}:{} to {}:{} due to transient failure: {}",
                            current.providerName(), current.modelName(),
                            next.providerName(), next.modelName(),
                            err.getMessage());
                    safeSendEvent(emitter, sseWritable, "status", Map.of(
                            "message", "Primary model busy — switching to backup model (" + next.modelName() + ")..."
                    ));
                    return buildResilientTokenFlux(
                            targets, index + 1, systemPrompt, userPrompt, hasEmittedToken, emitter, sseWritable);
                });
    }

    private Flux<String> invokeTarget(ChatTarget target, String systemPrompt, String userPrompt) {
        var promptSpec = ChatClient.builder(target.chatModel())
                .build()
                .prompt()
                .system(systemPrompt)
                .user(userPrompt);

        if (target.optionsBuilder() != null) {
            var builder = target.optionsBuilder().get();
            if (builder != null) {
                promptSpec = promptSpec.options(builder);
            }
        }

        return promptSpec.stream().content();
    }

    public static boolean isTransientOverloadError(Throwable t) {
        Throwable current = t;
        while (current != null) {
            String msg = current.getMessage();
            if (msg != null) {
                String lower = msg.toLowerCase();
                if (lower.contains("503")
                        || lower.contains("unavailable")
                        || lower.contains("high demand")
                        || lower.contains("overloaded")
                        || lower.contains("temporarily")
                        || lower.contains("502")
                        || lower.contains("504")
                        || lower.contains("429")
                        || lower.contains("resource_exhausted")
                        || lower.contains("timeout")
                        || lower.contains("timed out")) {
                    return true;
                }
            }
            current = current.getCause();
        }
        return false;
    }

    public static StructuredStreamError classifyError(Throwable t) {
        if (t == null) {
            return new StructuredStreamError("STREAM_ERROR", 500, true, 5,
                    "AI service encountered an unexpected error. Please try again.");
        }

        Throwable current = t;
        String bestMessage = t.getMessage();
        while (current != null) {
            String msg = current.getMessage();
            if (msg != null && !msg.isBlank()) {
                bestMessage = msg;
                String lower = msg.toLowerCase();
                if (msg.contains("503") || lower.contains("unavailable") || lower.contains("high demand") || lower.contains("overloaded")) {
                    return new StructuredStreamError(
                            "MODEL_OVERLOADED",
                            503,
                            true,
                            10,
                            "The AI model is currently experiencing high demand (503). Automatic retries were attempted; please retry in a few seconds.");
                }
                if (msg.contains("429") || lower.contains("quota") || lower.contains("resource_exhausted") || lower.contains("rate limit")) {
                    return new StructuredStreamError(
                            "RATE_LIMITED",
                            429,
                            true,
                            30,
                            "AI rate limit / quota reached (429). Please wait ~30 seconds before retrying.");
                }
                if (msg.contains("404") || lower.contains("not found")) {
                    return new StructuredStreamError(
                            "MODEL_NOT_FOUND",
                            404,
                            false,
                            0,
                            "Configured AI model was not found (" + msg + "). Check GEMINI_CHAT_MODEL in backend/.env.");
                }
                if (msg.contains("401") || msg.contains("403") || lower.contains("api key") || lower.contains("unauthorized")) {
                    return new StructuredStreamError(
                            "AUTH_ERROR",
                            401,
                            false,
                            0,
                            "AI provider authentication failed. Please verify your GEMINI_API_KEY / OPENAI_API_KEY.");
                }
            }
            current = current.getCause();
        }

        String fallbackMsg = (bestMessage != null && !bestMessage.isBlank())
                ? bestMessage
                : "AI response error occurred (" + t.getClass().getSimpleName() + ").";
        return new StructuredStreamError("STREAM_ERROR", 500, true, 5, fallbackMsg);
    }

    private void completeStream(
            SseEmitter emitter,
            AtomicBoolean sseWritable,
            UUID sessionId,
            StringBuilder fullReply,
            List<CitationDto> citations) {
        try {
            String replyText = fullReply.toString();
            if (replyText.isBlank()) {
                safeSendEvent(emitter, sseWritable, "error", new StructuredStreamError(
                        "EMPTY_RESPONSE",
                        502,
                        true,
                        5,
                        "The AI model completed without returning text. Please retry."));
                completeEmitterQuietly(emitter, sseWritable);
                return;
            }

            ChatMessage assistant = chatMessageRepository.save(ChatMessage.builder()
                    .sessionId(sessionId)
                    .role(MessageRole.ASSISTANT)
                    .content(replyText)
                    .citations(citationMapper.toJson(citations))
                    .build());

            safeSendEvent(emitter, sseWritable, "assistant_message", toMessageResponse(assistant));
            safeSendEvent(emitter, sseWritable, "done", "[DONE]");
            completeEmitterQuietly(emitter, sseWritable);
        } catch (Exception ex) {
            log.error("Failed completing chat stream for session {}", sessionId, ex);
            completeEmitterQuietly(emitter, sseWritable);
        }
    }

    private void safeSendEvent(SseEmitter emitter, AtomicBoolean sseWritable, String name, Object payload) {
        if (!sseWritable.get()) {
            return;
        }
        try {
            String serialized = payload instanceof String && "[DONE]".equals(payload)
                    ? "[DONE]"
                    : toJson(payload);
            emitter.send(SseEmitter.event()
                    .name(name)
                    .data(serialized));
        } catch (Exception ignored) {
            sseWritable.set(false);
        }
    }

    private void completeEmitterQuietly(SseEmitter emitter, AtomicBoolean sseWritable) {
        if (!sseWritable.compareAndSet(true, false)) {
            return;
        }
        try {
            emitter.complete();
        } catch (Exception ignored) {
        }
    }

    private void releaseSafely(Runnable release) {
        if (release != null) {
            try {
                release.run();
            } catch (Exception ignored) {
            }
        }
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            log.warn("Failed to serialize SSE payload to JSON", e);
            return String.valueOf(obj);
        }
    }

    private ChatMessageResponse toMessageResponse(ChatMessage message) {
        return new ChatMessageResponse(
                message.getId(),
                message.getRole(),
                message.getContent(),
                citationMapper.fromJson(message.getCitations()),
                message.getCreatedAt());
    }
}
